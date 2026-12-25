import { withBody, withHousehold, dbFail, fail } from "@/lib/api";
import { ProjectUpdate } from "@/lib/schemas/home";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return withBody(req, ProjectUpdate, async (body, { db }) => {
    if (Object.keys(body).length === 0) return fail("Nothing to change.");
    const patch = { ...body, ...(body.status ? { completed_at: body.status === "done" ? new Date().toISOString() : null } : {}) };
    const { data, error } = await db.from("projects").update(patch).eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("That project no longer exists.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.from("projects").delete().eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json({ ok: true }) : fail("That project no longer exists.", 404);
  });
}
