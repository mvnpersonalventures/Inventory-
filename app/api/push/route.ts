import { z } from "zod";
import { dbFail, withBody } from "@/lib/api";
import { PushSubscriptionBody } from "@/lib/schemas/home";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  return withBody(req, PushSubscriptionBody, async ({ endpoint, keys }, { household, user }) => {
    // Service role because a shared phone keeps its endpoint when a different
    // person signs in, and RLS hides the previous owner's row. Holding the
    // endpoint and keys proves this request comes from that device.
    const { error } = await createAdminClient().from("push_subscriptions").upsert({
      endpoint, user_id: user.id, household_id: household.household_id, ...keys, last_notified_on: null,
    });
    return error ? dbFail(error) : Response.json({ ok: true }, { status: 201 });
  });
}

export async function DELETE(req: Request) {
  return withBody(req, z.object({ endpoint: z.string().max(1000) }), async ({ endpoint }, { db }) => {
    const { error } = await db.from("push_subscriptions").delete().eq("endpoint", endpoint);
    return error ? dbFail(error) : Response.json({ ok: true });
  });
}
