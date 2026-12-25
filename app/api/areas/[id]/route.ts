import { withBody, withHousehold, dbFail, fail } from "@/lib/api";
import { AreaUpdate } from "@/lib/schemas/home";

type Params = { params: Promise<{ id: string }> };
const UNPLACED = { floor: null, x: null, y: null, w: null, d: null };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return withBody(req, AreaUpdate, async ({ geometry, ...rest }, { db }) => {
    if (rest.parent_id === id) return fail("A room can't be inside itself.");
    const patch = { ...rest, ...(geometry === undefined ? {} : geometry ?? UNPLACED) };
    if (Object.keys(patch).length === 0) return fail("Nothing to change.");
    const { data, error } = await db.from("areas").update(patch).eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("That room no longer exists.", 404);
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.from("areas").delete().eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json({ ok: true }) : fail("That room no longer exists.", 404);
  });
}
