import { withBody, withHousehold, dbFail, fail } from "@/lib/api";
import { AssetUpdate } from "@/lib/schemas/home";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return withBody(req, AssetUpdate, async ({ retired, ...rest }, { db }) => {
    const patch = { ...rest, ...(retired === undefined ? {} : { retired_at: retired ? new Date().toISOString() : null }) };
    if (Object.keys(patch).length === 0) return fail("Nothing to change.");
    const { data, error } = await db.from("assets").update(patch).eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("That appliance no longer exists.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.from("assets").delete().eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json({ ok: true }) : fail("That appliance no longer exists.", 404);
  });
}
