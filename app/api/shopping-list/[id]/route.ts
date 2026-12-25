import { z } from "zod";
import { dbFail, fail, withBody, withHousehold } from "@/lib/api";
import { today } from "@/lib/today";

const Body = z.object({ completed: z.boolean() });
type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return withBody(req, Body, async ({ completed }, { db }) => {
    const { data, error } = await db.rpc("set_bought", { p_row: id, p_bought: completed, p_today: await today() });
    if (error) return dbFail(error);
    return data.length ? Response.json({ area_id: data[0]!.area_id }) : fail("Someone removed that already.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { error } = await db.from("shopping_list_items").delete().eq("id", id);
    return error ? dbFail(error) : Response.json({ ok: true });
  });
}
