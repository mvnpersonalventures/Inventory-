import { z } from "zod";
import { dbFail, fail, withBody } from "@/lib/api";
import { removeAllFiles } from "@/lib/house/photos";
import { listHomes, MAX_HOMES, openHome } from "@/lib/household";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;
const Name = z.object({ name: z.string().trim().min(1).max(80) });

/** Creates a home. A database trigger adds the creator as owner and the starter rooms. */
export async function POST(req: Request) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail("Sign in again.", 401);
  const body = Name.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail("Give your home a name.");
  if ((await listHomes()).length >= MAX_HOMES) return fail(`You can have up to ${MAX_HOMES} homes.`, 409);
  const { data, error } = await db.from("households").insert({ name: body.data.name, created_by: user.id }).select("id").single();
  if (error) return dbFail(error);
  await openHome(data.id);
  return Response.json({ id: data.id }, { status: 201 });
}

export async function PATCH(req: Request) {
  return withBody(req, Name, async ({ name }, { db, household }) => {
    const { data, error } = await db.from("households").update({ name }).eq("id", household.household_id).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("Only an owner can rename the home.", 403);
  });
}

/** Deletes the open home for everyone in it. `id` guards against a stale screen showing another one. */
export async function DELETE(req: Request) {
  return withBody(req, z.object({ id: z.string().uuid(), confirm: z.string() }), async ({ id, confirm }, { household }) => {
    if (household.role !== "owner") return fail("Only an owner can delete the home.", 403);
    if (id !== household.household_id || confirm.trim() !== household.name.trim()) return fail("Type the home's name exactly to confirm.");
    const admin = createAdminClient();
    try {
      // Files first: if this fails the home still exists and can be deleted again.
      await removeAllFiles(id);
      for (const table of ["scan_photos", "audit_log"] as const) {
        const { error } = await admin.from(table).delete().eq("household_id", id);
        if (error) throw new Error(error.message);
      }
      const { error } = await admin.from("households").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return Response.json({ ok: true });
    } catch (e) {
      console.error("home deletion", e);
      return fail("Couldn't finish deleting this home. Try again.", 502);
    }
  });
}
