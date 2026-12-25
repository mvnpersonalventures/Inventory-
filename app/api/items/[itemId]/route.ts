import { dbFail, fail, withBody, withHousehold } from "@/lib/api";
import { ItemMutation } from "@/lib/schemas/api";

type Params = { params: Promise<{ itemId: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { itemId } = await params;
  return withBody(req, ItemMutation, async (body, { db }) => {
    if (Object.keys(body).length === 0) return fail("Nothing to change.");
    const { data, error } = await db.from("items").update(body).eq("id", itemId).is("deleted_at", null).select("id, is_low").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("That item no longer exists.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { itemId } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.from("items").update({ deleted_at: new Date().toISOString() }).eq("id", itemId).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json({ ok: true }) : fail("That item no longer exists.", 404);
  });
}
