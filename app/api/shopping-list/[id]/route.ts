import { z } from "zod";
import { dbFail, fail, withBody, withHousehold } from "@/lib/api";

const Body = z.object({ completed: z.boolean() });
type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return withBody(req, Body, async ({ completed }, { db }) => {
    const { data, error } = await db.from("shopping_list_items")
      .update({ completed_at: completed ? new Date().toISOString() : null }).eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("Someone removed that already.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { error } = await db.from("shopping_list_items").delete().eq("id", id);
    return error ? dbFail(error) : Response.json({ ok: true });
  });
}
