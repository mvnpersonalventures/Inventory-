import { dbFail, fail, withHousehold } from "@/lib/api";
import { PHOTO_BUCKET, photoPath, removePhotos } from "@/lib/house/photos";

type Params = { params: Promise<{ id: string }> };

/** Serves a photo to people who live there. There are no public or shareable links. */
export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { data } = await db.from("area_photos").select("id, household_id").eq("id", id).maybeSingle();
    if (!data) return fail("Photo not found.", 404);
    // The caller's own session, so storage rules check them a second time.
    const file = await db.storage.from(PHOTO_BUCKET).download(photoPath(data.household_id, data.id, new URL(req.url).searchParams.has("small")));
    if (file.error) return fail("Photo not found.", 404);
    return new Response(file.data, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", Vary: "Cookie" } });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.from("area_photos").select("id, household_id").eq("id", id).maybeSingle();
    if (error) return dbFail(error);
    if (!data) return fail("That photo is already gone.", 404);
    try { await removePhotos([data]); } catch (e) { console.error("photo delete", e); return fail("Couldn't delete that photo. Try again.", 502); }
    return Response.json({ ok: true });
  });
}
