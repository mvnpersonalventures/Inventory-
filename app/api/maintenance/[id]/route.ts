import { withBody, withHousehold, dbFail, fail } from "@/lib/api";
import { TaskUpdate } from "@/lib/schemas/home";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return withBody(req, TaskUpdate, async (body, { db }) => {
    if (Object.keys(body).length === 0) return fail("Nothing to change.");
    const { data, error } = await db.from("maintenance_tasks").update(body).eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("That task no longer exists.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.from("maintenance_tasks").delete().eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json({ ok: true }) : fail("That task no longer exists.", 404);
  });
}
