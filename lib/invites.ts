import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Service role, because someone invited can't see a home they aren't in yet.
 * Callers pass the email of the signed-in session, which Supabase has verified.
 */
export async function openInvites(email: string) {
  const { data, error } = await createAdminClient().from("household_invites").select("id, household_id, token, expires_at")
    .eq("email", email.toLowerCase()).is("accepted_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(10);
  if (error) throw new Error("Couldn't check for invites.");
  const { data: homes } = data.length ? await createAdminClient().from("households").select("id, name").in("id", data.map((i) => i.household_id)) : { data: [] };
  // Being invited twice to one home is still one home.
  return data.filter((i, n) => data.findIndex((o) => o.household_id === i.household_id) === n)
    .flatMap((i) => { const home = homes?.find((h) => h.id === i.household_id); return home ? [{ ...i, name: home.name }] : []; });
}
