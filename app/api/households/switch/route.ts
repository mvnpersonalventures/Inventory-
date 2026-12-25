import { z } from "zod";
import { fail, withBody } from "@/lib/api";
import { listHomes, openHome } from "@/lib/household";

export async function POST(req: Request) {
  return withBody(req, z.object({ id: z.string().uuid() }), async ({ id }) => {
    if (!(await listHomes()).some((h) => h.household_id === id)) return fail("You're no longer part of that home.", 404);
    await openHome(id);
    return Response.json({ ok: true });
  });
}
