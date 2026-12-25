import { dbFail, fail, withHousehold } from "@/lib/api";
import { checkJpeg, MAX_PHOTOS_PER_HOME, PHOTO_BUCKET, photoPath } from "@/lib/house/photos";
import { createAdminClient } from "@/lib/supabase/admin";

/** Stores one photo and its thumbnail. It belongs to no room until the house is saved. */
export async function POST(req: Request) {
  return withHousehold(async ({ db, household }) => {
    const form = await req.formData().catch(() => null);
    const [photo, thumb] = await Promise.all([checkJpeg(form?.get("photo") ?? null), checkJpeg(form?.get("thumb") ?? null)]);
    if (!photo || !thumb) return fail("That photo couldn't be used. Try a different one.");

    const { count, error } = await db.from("area_photos").select("id", { count: "exact", head: true }).eq("household_id", household.household_id);
    if (error) return dbFail(error);
    if ((count ?? 0) >= MAX_PHOTOS_PER_HOME) return fail(`A home can hold ${MAX_PHOTOS_PER_HOME} photos. Delete some first.`, 409);

    // Service role: members can't write files or photo rows directly.
    const admin = createAdminClient();
    const id = crypto.randomUUID();
    const row = await admin.from("area_photos").insert({ id, household_id: household.household_id, width: photo.width, height: photo.height });
    if (row.error) return dbFail(row.error);
    // Row first: if an upload fails, the daily cleanup finds and removes it.
    const store = admin.storage.from(PHOTO_BUCKET);
    const saved = await Promise.all([
      store.upload(photoPath(household.household_id, id), photo.bytes, { contentType: "image/jpeg" }),
      store.upload(photoPath(household.household_id, id, true), thumb.bytes, { contentType: "image/jpeg" }),
    ]);
    const failed = saved.find((s) => s.error);
    if (failed) { console.error("photo upload", failed.error?.message); return fail("Couldn't upload that photo. Try again.", 502); }
    return Response.json({ id }, { status: 201 });
  });
}
