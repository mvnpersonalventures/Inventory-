import { fail, withHousehold } from "@/lib/api";
import { checkListing } from "@/lib/house/listing";
import { checkJpeg } from "@/lib/house/photos";
import { ReadError, readListing, withReader } from "@/lib/house/read";
import { MAX_LISTING_BYTES, MAX_LISTING_PAGES } from "@/lib/schemas/house";
import { today } from "@/lib/today";

export const maxDuration = 120;

/** Reads a listing sheet, as a PDF or pictures of one. The file is never stored. */
export async function POST(req: Request) {
  return withHousehold(async (ctx) => {
    const form = await req.formData().catch(() => null);
    const file = form?.get("pdf");
    let source: Parameters<typeof readListing>[1];
    if (file instanceof File) {
      if (file.size > MAX_LISTING_BYTES) return fail("That PDF is too big. Use screenshots of the pages with room sizes and features.", 413);
      const bytes = Buffer.from(await file.arrayBuffer());
      if (!bytes.subarray(0, 1024).includes("%PDF-")) return fail("That file isn't a PDF. Use a PDF or a picture of the listing.");
      source = { pdf: bytes.toString("base64") };
    } else {
      const pages = await Promise.all((form?.getAll("photo") ?? []).slice(0, MAX_LISTING_PAGES).map(checkJpeg));
      if (pages.length === 0 || pages.some((p) => !p)) return fail("That picture couldn't be used. Try a different one.");
      source = { pictures: pages.map((p) => ({ base64: Buffer.from(p!.bytes).toString("base64"), width: p!.width, height: p!.height })) };
    }
    return withReader(ctx, async () => {
      const found = checkListing(await readListing(ctx, source, req.signal), Number((await today()).slice(0, 4)));
      if (found.rooms.length + found.systems.length === 0) throw new ReadError("Couldn't find rooms or equipment on that. Use the page with room sizes and features.");
      return found;
    });
  });
}
