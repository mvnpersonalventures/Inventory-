import { withBody, dbFail } from "@/lib/api";
import { starterTasks } from "@/lib/home/upkeep";
import { today } from "@/lib/today";
import { AssetCreate } from "@/lib/schemas/home";

/** Adds an appliance and the upkeep schedule that comes with its kind. */
export async function POST(req: Request) {
  return withBody(req, AssetCreate, async (body, { db, household }) => {
    const { data: asset, error } = await db.from("assets")
      .insert({ ...body, household_id: household.household_id }).select("id").single();
    if (error) return dbFail(error);

    const tasks = starterTasks(body.kind, body.installed_on, await today())
      .map((t) => ({ household_id: household.household_id, asset_id: asset.id, area_id: null, ...t }));
    if (tasks.length) {
      const added = await db.from("maintenance_tasks").insert(tasks);
      if (added.error) {
        await db.from("assets").delete().eq("id", asset.id);
        return dbFail(added.error);
      }
    }
    return Response.json({ id: asset.id, tasks: tasks.length }, { status: 201 });
  });
}
