import { dbFail, fail, withBody, withHousehold } from "@/lib/api";
import { NoteBody } from "@/lib/schemas/home";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return withBody(req, NoteBody, async (body, { db }) => {
    const { data, error } = await db.from("home_notes").update(body).eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("That was already deleted.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { error } = await db.from("home_notes").delete().eq("id", id);
    return error ? dbFail(error) : Response.json({ ok: true });
  });
}
