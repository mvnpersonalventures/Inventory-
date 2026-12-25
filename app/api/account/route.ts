import { z } from "zod";
import { fail } from "@/lib/api";
import { removeAllFiles } from "@/lib/house/photos";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

/**
 * Deletes the person, and every home nobody else lives in, photos included.
 * Files go first: if a step fails, the account still exists and they can retry,
 * rather than leaving pictures of their home behind with no owner.
 */
export async function DELETE(req: Request) {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return fail("Sign in again.", 401);
  if (!z.object({ confirm: z.literal("DELETE") }).safeParse(await req.json().catch(() => null)).success) return fail("Type DELETE to confirm.");
  const admin = createAdminClient();
  try {
    const homes = await admin.rpc("homes_only_mine", { p_user: user.id });
    if (homes.error) throw new Error(homes.error.message);
    for (const id of homes.data) await removeAllFiles(id);
    const erased = await admin.rpc("erase_user", { p_user: user.id });
    if (erased.error) throw new Error(erased.error.message);
    const gone = await admin.auth.admin.deleteUser(user.id);
    if (gone.error) throw new Error(gone.error.message);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("account deletion", e);
    return fail("Couldn't finish deleting your account. Try again.", 502);
  }
}
