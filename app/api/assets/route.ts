import { withBody, dbFail } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { kindOf } from "@/lib/home/catalog";
import { today } from "@/lib/today";
import { AssetCreate } from "@/lib/schemas/home";

/** Adds an appliance and the upkeep schedule that comes with its kind. */
export async function POST(req: Request) {
  return withBody(req, AssetCreate, async (body, { db, household }) => {
    const { data: asset, error } = await db.from("assets")
      .insert({ ...body, household_id: household.household_id }).select("id").single();
    if (error) return dbFail(error);

    const now = await today();
    const tasks = kindOf(body.kind).maintenance.map((m, i) => {
      // We don't know when it was last done. Count from installation if that
      // is recent; otherwise ask soon, spaced out so one new appliance
      // doesn't fill a whole weekend.
      const fromInstall = body.installed_on ? addDays(body.installed_on, m.days) : null;
      return {
        household_id: household.household_id, asset_id: asset.id, area_id: null, title: m.title,
        interval_days: m.days, est_minutes: m.minutes, est_cost: m.cost, supplies: m.supplies ?? null,
        next_due_on: fromInstall && fromInstall > now ? fromInstall : addDays(now, Math.min(7 + i * 14, m.days)),
      };
    });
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
