import { withBody, dbFail } from "@/lib/api";
import { AreaCreate } from "@/lib/schemas/home";

export async function POST(req: Request) {
  return withBody(req, AreaCreate, async ({ geometry, ...area }, { db, household }) => {
    const { data, error } = await db.from("areas")
      .insert({ ...area, ...(geometry ?? {}), household_id: household.household_id, sort_order: 200 })
      .select("id, name, icon, kind, parent_id, floor, x, y, w, d, is_default").single();
    return error ? dbFail(error) : Response.json(data, { status: 201 });
  });
}
