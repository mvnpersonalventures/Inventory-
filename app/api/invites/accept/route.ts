import { z } from "zod";
import { fail } from "@/lib/api";
import { listHomes, MAX_HOMES, openHome } from "@/lib/household";
import { openInvites } from "@/lib/invites";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user?.email) return fail("Sign in again.", 401);
  const body = z.object({ id: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  const invite = body.success && (await openInvites(user.email)).find((i) => i.id === body.data.id);
  if (!invite) return fail("This invite has expired or was canceled. Ask for a new one.", 404);
  const homes = await listHomes();
  const admin = createAdminClient();
  if (!homes.some((h) => h.household_id === invite.household_id)) {
    if (homes.length >= MAX_HOMES) return fail(`You can be in up to ${MAX_HOMES} homes. Leave one first.`, 409);
    const { error } = await admin.from("household_members").insert({ household_id: invite.household_id, user_id: user.id, role: "member" });
    if (error) { console.error("join", error.message); return fail("Couldn't join. Try again.", 500); }
  }
  await admin.from("household_invites").update({ accepted_at: new Date().toISOString() }).eq("household_id", invite.household_id).eq("email", user.email.toLowerCase()).is("accepted_at", null);
  await openHome(invite.household_id);
  return Response.json({ ok: true });
}
