import "server-only";

import type { createClient } from "@/lib/supabase/server";
import { forecast, type Forecast } from "@/lib/home/forecast";
import type { WorkItem } from "@/lib/home/planner";
import type { Database } from "@/lib/supabase/types";

type Db = Awaited<ReturnType<typeof createClient>>;
type Tables = Database["public"]["Tables"];
export type Area = Pick<Tables["areas"]["Row"], "id" | "name" | "icon" | "kind" | "parent_id" | "floor" | "x" | "y" | "w" | "d" | "is_default" | "size_estimated" | "floor_color" | "wall_color" | "floor_material" | "layout">;
export type Photo = Pick<Tables["area_photos"]["Row"], "id" | "area_id" | "width" | "height">;
export type Asset = Tables["assets"]["Row"] & { place: string | null; forecast: Forecast | null };
export type Task = Tables["maintenance_tasks"]["Row"];
export type Project = Tables["projects"]["Row"];

/** Everything about the building. RLS limits it to the caller's household. */
export async function loadHome(db: Db, householdId: string, today: string) {
  const [areas, assets, tasks, projects, photos, listed] = await Promise.all([
    db.from("areas").select("id, name, icon, kind, parent_id, floor, x, y, w, d, is_default, size_estimated, floor_color, wall_color, floor_material, layout")
      .eq("household_id", householdId).order("sort_order").order("name"),
    db.from("assets").select("*").eq("household_id", householdId).is("retired_at", null).order("name"),
    db.from("maintenance_tasks").select("*").eq("household_id", householdId).order("next_due_on"),
    db.from("projects").select("*").eq("household_id", householdId).neq("status", "done")
      .order("priority").order("created_at"),
    db.from("area_photos").select("id, area_id, width, height").eq("household_id", householdId).not("area_id", "is", null).order("position").order("created_at").order("id"),
    db.from("shopping_list_items").select("task_id").eq("household_id", householdId).is("stocked_at", null).not("task_id", "is", null),
  ]);
  // An empty screen would read as "nothing to do", so surface the failure.
  const error = areas.error ?? assets.error ?? tasks.error ?? projects.error ?? photos.error ?? listed.error;
  if (error) throw new Error(`Couldn't load your home: ${error.message}`);

  const placeName = new Map(areas.data!.map((a) => [a.id, a.name]));
  const place = (id: string | null) => (id ? placeName.get(id) ?? null : null);
  const live: Asset[] = assets.data!.map((a) => ({ ...a, place: place(a.area_id), forecast: forecast(a, today) }));
  const byId = new Map(live.map((a) => [a.id, a]));
  // Upkeep for something that has been replaced no longer applies.
  const activeTasks = tasks.data!.filter((t) => !t.asset_id || byId.has(t.asset_id));

  // Which jobs already have their part, or have it on the way.
  const partIds = [...new Set(activeTasks.flatMap((t) => t.part_item_id ?? []))];
  const stock = partIds.length ? await db.from("items").select("id").in("id", partIds).is("deleted_at", null).gte("quantity", 1) : { data: [], error: null };
  if (stock.error) throw new Error(`Couldn't load your home: ${stock.error.message}`);
  const inStock = new Set(stock.data.map((i) => i.id));
  const parts: Record<string, "have" | "listed"> = {};
  for (const l of listed.data!) parts[l.task_id!] = "listed";
  for (const t of activeTasks) if (t.part_item_id && inStock.has(t.part_item_id)) parts[t.id] = "have";

  const work: WorkItem[] = [
    ...activeTasks.map((t): WorkItem => {
      const asset = t.asset_id ? byId.get(t.asset_id) : undefined;
      return {
        id: t.id, source: "maintenance", title: asset ? `${t.title}: ${asset.name}` : t.title,
        place: place(t.area_id) ?? asset?.place ?? null, due: t.next_due_on,
        minutes: t.est_minutes, cost: t.est_cost, priority: 2, part: parts[t.id],
      };
    }),
    ...projects.data!.filter((p) => p.status !== "idea").map((p): WorkItem => ({
      id: p.id, source: "project", title: p.title, place: place(p.area_id) ?? byId.get(p.asset_id ?? "")?.place ?? null,
      due: p.due_on, minutes: p.est_minutes, cost: p.est_cost, priority: p.priority, status: p.status,
    })),
  ];
  return { areas: areas.data! as Area[], assets: live, tasks: activeTasks, projects: projects.data!, photos: photos.data! as Photo[], work, parts };
}
export type Home = Awaited<ReturnType<typeof loadHome>>;
