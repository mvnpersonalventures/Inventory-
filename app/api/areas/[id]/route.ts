import { z } from "zod";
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

/** `?move_to=` keeps what is in the room by moving it somewhere else first. */
export async function DELETE(req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const to = z.string().uuid().nullable().safeParse(new URL(req.url).searchParams.get("move_to"));
    if (!to.success) return fail("Pick a room to move things to.");
    const { data, error } = await db.rpc("delete_area", { p_area: id, p_move_to: to.data });
    if (error) return dbFail(error);
    return data ? Response.json({ ok: true }) : fail("That room no longer exists.", 404);
  });
}
