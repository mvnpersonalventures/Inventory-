import "server-only";

import type { Ctx } from "@/lib/api";
import { fitsReader, jpegSize } from "@/lib/house/image-size";
import { ReadError, type ReadImage } from "@/lib/house/read";
import { createAdminClient } from "@/lib/supabase/admin";

export const PHOTO_BUCKET = "home-photos";
export const MAX_PHOTO_BYTES = 3_500_000; // under the 4.5 MB request limit, with a thumbnail
export const MAX_PHOTOS_PER_HOME = 400;

/** Always derived from ids, never from anything a client or a row says. */
export const photoPath = (householdId: string, id: string, small = false) => `${householdId}/${id}${small ? "-s" : ""}.jpg`;

/** An uploaded picture that really is a JPEG the reader can take as is. */
export async function checkJpeg(file: FormDataEntryValue | null): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (!(file instanceof File) || file.size > MAX_PHOTO_BYTES) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const size = jpegSize(bytes);
  return size && fitsReader(size.w, size.h) ? { bytes, width: size.w, height: size.h } : null;
}

/** Loads photos for reading, in the order asked for. Row-level security decides which ids exist. */
export async function loadPhotos({ db, household }: Ctx, ids: string[]): Promise<(ReadImage & { id: string })[]> {
  const { data, error } = await db.from("area_photos").select("id, width, height").in("id", ids).eq("household_id", household.household_id);
  if (error) throw new Error(error.message);
  if (data.length !== new Set(ids).size) throw new ReadError("Some photos are no longer available. Add them again.");
  const store = createAdminClient().storage.from(PHOTO_BUCKET);
  return Promise.all(ids.map(async (id) => {
    const row = data.find((p) => p.id === id)!;
    const file = await store.download(photoPath(household.household_id, id));
    if (file.error) throw new Error(`photo ${id}: ${file.error.message}`);
    return { id, width: row.width, height: row.height, base64: Buffer.from(await file.data.arrayBuffer()).toString("base64") };
  }));
}

/** Files first: if this fails, the rows are still there to try again from. */
export async function removePhotos(photos: { id: string; household_id: string }[]): Promise<void> {
  if (photos.length === 0) return;
  const admin = createAdminClient();
  const files = await admin.storage.from(PHOTO_BUCKET).remove(photos.flatMap((p) => [photoPath(p.household_id, p.id), photoPath(p.household_id, p.id, true)]));
  if (files.error) throw new Error(files.error.message);
  const rows = await admin.from("area_photos").delete().in("id", photos.map((p) => p.id));
  if (rows.error) throw new Error(rows.error.message);
}

/** Every file a home has, in both buckets. For when the home itself is deleted. */
export async function removeAllFiles(householdId: string): Promise<void> {
  const storage = createAdminClient().storage;
  for (const bucket of [PHOTO_BUCKET, "scan-photos"]) {
    const empty = async (folder: string): Promise<void> => {
      for (;;) {
        const { data, error } = await storage.from(bucket).list(folder, { limit: 500 });
        if (error) throw new Error(error.message);
        if (data.length === 0) return;
        // Folders come back without an id.
        for (const f of data.filter((x) => !x.id)) await empty(`${folder}/${f.name}`);
        const files = data.filter((x) => x.id).map((x) => `${folder}/${x.name}`);
        if (files.length === 0) return;
        const gone = await storage.from(bucket).remove(files);
        if (gone.error) throw new Error(gone.error.message);
      }
    };
    await empty(householdId);
  }
}
