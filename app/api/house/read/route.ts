import { withBody } from "@/lib/api";
import { loadPhotos } from "@/lib/house/photos";
import { ReadError, readHouse, withReader } from "@/lib/house/read";
import { checkHouse } from "@/lib/house/reading";
import { ReadHouseRequest } from "@/lib/schemas/house";

export const maxDuration = 300;

/** Video frames, photos and floor plans in; one drawing of the house out. Nothing is saved. */
export async function POST(req: Request) {
  return withBody(req, ReadHouseRequest, ({ plan_ids, photo_ids, film, rooms, only, listing }, ctx) => withReader(ctx, async () => {
    const [plans, photos] = await Promise.all([loadPhotos(ctx, plan_ids), loadPhotos(ctx, photo_ids)]);
    const found = checkHouse(await readHouse(ctx, plans, photos, { known: rooms, only, film, listing }, req.signal), [...plans.map((p) => ({ ...p, plan: true })), ...photos.map((p) => ({ ...p, plan: false }))], film);
    if (found.rooms.length === 0) throw new ReadError(photo_ids.length ? "Couldn't make out a room in those pictures. Try stepping back to a corner with the lights on." : "Couldn't find any rooms on that plan. Try a straight-on, well-lit picture of the whole page.");
    // Taken from inside one room, so that is where every photo goes.
    if (only) {
      const kept = new Set([...found.rooms.flatMap((r) => r.photo_ids), ...found.loose]);
      return { ...found, loose: [], appliances: found.appliances.map((a) => ({ ...a, room: 0 })), rooms: [{ ...found.rooms[0]!, existing: only, photo_ids: photo_ids.filter((p) => kept.has(p)) }] };
    }
    // A video shows each room many times over. Keep the best few, and any an appliance is pinned to.
    if (film) {
      const pinned = new Set(found.appliances.map((a) => a.photo_id));
      return { ...found, loose: [], rooms: found.rooms.map((r) => ({ ...r, photo_ids: r.photo_ids.filter((p, i) => i < 3 || pinned.has(p)) })) };
    }
    return found;
  }));
}
