import { z } from "zod";
import { fail, withHousehold, type Ctx } from "@/lib/api";
import { csv } from "@/lib/csv";
import { today } from "@/lib/today";

const What = z.enum(["inventory", "appliances", "upkeep"]);
const PAGE = 1000; // the API returns at most this many rows at a time

async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...data!);
    if (data!.length < PAGE) return rows;
  }
}

async function build(what: z.infer<typeof What>, { db, household: { household_id: home } }: Ctx): Promise<string> {
  const areas = await all((a, b) => db.from("areas").select("id, name").eq("household_id", home).order("id").range(a, b));
  const place = (id: string | null) => areas.find((x) => x.id === id)?.name;
  if (what === "inventory") {
    const rows = await all((a, b) => db.from("items").select("*").eq("household_id", home).is("deleted_at", null).order("name").order("id").range(a, b));
    return csv(["Name", "Brand", "Quantity", "Unit", "Where", "Purchased", "Expires", "Notes"],
      rows.map((i) => [i.name, i.brand, i.quantity, i.unit, place(i.area_id), i.purchased_at, i.expiration_date, i.notes]));
  }
  const assets = await all((a, b) => db.from("assets").select("*").eq("household_id", home).order("name").order("id").range(a, b));
  if (what === "appliances")
    return csv(["Name", "Type", "Room", "Brand", "Model", "Serial", "Installed", "Warranty ends", "Cost to replace", "Condition", "Removed", "Notes"],
      assets.map((x) => [x.name, x.kind, place(x.area_id), x.brand, x.model, x.serial, x.installed_on, x.warranty_until, x.replacement_cost, x.condition, x.retired_at?.slice(0, 10), x.notes]));
  const tasks = await all((a, b) => db.from("maintenance_tasks").select("*").eq("household_id", home).order("id").range(a, b));
  const log = await all((a, b) => db.from("maintenance_log").select("*").eq("household_id", home).order("done_on", { ascending: false }).order("id").range(a, b));
  return csv(["Done", "Job", "Appliance", "Cost"], log.map((l) => {
    const t = tasks.find((x) => x.id === l.task_id);
    return [l.done_on, t?.title, assets.find((x) => x.id === t?.asset_id)?.name, l.cost];
  }));
}

export async function GET(req: Request) {
  return withHousehold(async (ctx) => {
    const what = What.safeParse(new URL(req.url).searchParams.get("what"));
    if (!what.success) return fail("Nothing to download.");
    try {
      return new Response(await build(what.data, ctx), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${what.data}-${await today()}.csv"`, "Cache-Control": "no-store" },
      });
    } catch (e) { console.error("export", e); return fail("Couldn't prepare that file. Try again.", 500); }
  });
}
