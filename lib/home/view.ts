import type { ViewRoom } from "@/components/house/HouseView";
import { addDays } from "@/lib/dates";
import type { Home } from "@/lib/home/load";

type Status = ViewRoom["status"];
const RANK: Record<Status, number> = { ok: 0, due: 1, late: 2 };
const worst = (list: Status[]) => list.reduce<Status>((a, b) => (RANK[b] > RANK[a] ? b : a), "ok");

/** What the 3D model shows for each placed room. */
export function toView(home: Home, today: string): { rooms: ViewRoom[]; hasAttic: boolean } {
  const soon = addDays(today, 7);
  const dueStatus = (due: string): Status => (due < today ? "late" : due <= soon ? "due" : "ok");
  const rooms = home.areas.flatMap((a): ViewRoom[] => {
    if (a.floor === null || a.x === null || a.y === null || a.w === null || a.d === null) return [];
    const inside = new Set([a.id, ...home.areas.filter((c) => c.parent_id === a.id).map((c) => c.id)]);
    const assets = home.assets.filter((x) => x.area_id && inside.has(x.area_id));
    const assetIds = new Set(assets.map((x) => x.id));
    const tasks = home.tasks.filter((t) => (t.area_id && inside.has(t.area_id)) || (t.asset_id && assetIds.has(t.asset_id)));
    const objects = assets.map((x) => ({
      id: x.id, kind: x.kind, name: x.name,
      tall: ["refrigerator", "water_heater", "furnace", "heat_pump"].includes(x.kind),
      status: worst([
        x.forecast?.level === "high" ? "late" : x.forecast?.level === "watch" ? "due" : "ok",
        ...tasks.filter((t) => t.asset_id === x.id).map((t) => dueStatus(t.next_due_on)),
      ]),
    }));
    const status = worst(tasks.map((t) => dueStatus(t.next_due_on)));
    const late = tasks.filter((t) => t.next_due_on < today).length;
    const due = tasks.filter((t) => t.next_due_on >= today && t.next_due_on <= soon).length;
    const photo = home.photos.find((p) => p.area_id === a.id);
    return [{
      layout: a.layout, estimated: a.size_estimated,
      look: a.floor_color || a.wall_color || photo || a.layout ? { floor: a.floor_color, wall: a.wall_color, material: a.floor_material, photo: photo ? `/api/photos/${photo.id}?small` : null } : undefined,
      id: a.id, name: a.name, floor: a.floor, x: a.x, y: a.y, w: a.w, d: a.d, objects, status,
      note: [late && `${late} overdue`, due && `${due} due soon`].filter(Boolean).join(", ") || null,
    }];
  });
  const top = Math.max(0, ...rooms.map((r) => r.floor));
  return { rooms, hasAttic: rooms.some((r) => r.floor === top && r.name === "Attic") };
}
