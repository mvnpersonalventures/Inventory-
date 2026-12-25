import { withBody } from "@/lib/api";
import { loadPhotos } from "@/lib/house/photos";
import { ReadError, readPlan, withReader } from "@/lib/house/read";
import { ReadPlanRequest } from "@/lib/schemas/house";

export const maxDuration = 300;

/** Floor plan pictures in, traced rooms out. Nothing is saved. */
export async function POST(req: Request) {
  return withBody(req, ReadPlanRequest, ({ photo_ids }, ctx) => withReader(ctx, async () => {
    const reading = await readPlan(ctx, await loadPhotos(ctx, photo_ids), req.signal);
    if (reading.rooms.length === 0) throw new ReadError("Couldn't find any rooms on that plan. Try a straight-on, well-lit picture of the whole page.");
    return reading;
  }));
}
