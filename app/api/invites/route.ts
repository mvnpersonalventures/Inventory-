import { randomBytes } from "node:crypto";
import { z } from "zod";
import { dbFail, fail, withBody } from "@/lib/api";
import { serverEnv } from "@/lib/env.server";

export async function POST(req: Request) {
  return withBody(req, z.object({ email: z.string().trim().toLowerCase().email() }), async ({ email }, { db, household, user }) => {
    if (household.role !== "owner") return fail("Only an owner can invite people.", 403);
    if (email === user.email?.toLowerCase()) return fail("That's your own email.");
    // A new link replaces the old one, so there is only ever one that works.
    const old = await db.from("household_invites").delete().eq("household_id", household.household_id).eq("email", email).is("accepted_at", null);
    if (old.error) return dbFail(old.error);
    const token = randomBytes(32).toString("hex");
    const { error } = await db.from("household_invites").insert({ household_id: household.household_id, email, token, invited_by: user.id });
    return error ? dbFail(error) : Response.json({ url: `${serverEnv().NEXT_PUBLIC_APP_URL}/join?token=${token}` }, { status: 201 });
  });
}
