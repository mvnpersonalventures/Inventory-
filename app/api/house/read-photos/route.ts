import { withBody } from "@/lib/api";
import { loadPhotos } from "@/lib/house/photos";
import { ReadError, readPhotos, withReader } from "@/lib/house/read";
import { checkPhotos } from "@/lib/house/reading";
import { ReadPhotosRequest } from "@/lib/schemas/house";

export const maxDuration = 300;

/** Room photos in; rooms, real colours and appliances out. Nothing is saved. */
export async function POST(req: Request) {
  return withBody(req, ReadPhotosRequest, ({ photo_ids, rooms, only }, ctx) => withReader(ctx, async () => {
    const photos = await loadPhotos(ctx, photo_ids);
    const found = checkPhotos(await readPhotos(ctx, photos, rooms, only, req.signal), photos);
    if (found.rooms.length === 0) throw new ReadError("Couldn't make out a room in those photos. Try stepping back to a corner with the lights on.");
    // Taken from inside one room, so that is where every photo goes.
    if (only) return { ...found, loose: [], rooms: [{ ...found.rooms[0]!, existing: only, photo_ids }] };
    return found;
  }));
}
