import { z } from "zod";
import { dbFail, fail, withBody } from "@/lib/api";

const Body = z.object({ user_id: z.string().uuid(), action: z.enum(["remove", "owner"]) });

/** Remove someone, leave, or make someone an owner. The database decides who may. */
export async function POST(req: Request) {
  return withBody(req, Body, async ({ user_id, action }, { db, household }) => {
    const { data, error } = await db.rpc("manage_member", { p_household: household.household_id, p_user: user_id, p_action: action });
    if (error) return dbFail(error);
    if (data === "ok") return Response.json({ ok: true });
    if (data === "alone") return fail("You're the only person here. Delete the home instead.", 409);
    return data === "missing" ? fail("They already left.", 404) : fail("Only an owner can do that.", 403);
  });
}
