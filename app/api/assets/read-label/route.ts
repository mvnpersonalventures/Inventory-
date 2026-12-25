import { fail, withHousehold } from "@/lib/api";
import { checkJpeg } from "@/lib/house/photos";
import { readLabel, withReader } from "@/lib/house/read";

export const maxDuration = 120;

/** Reads an appliance's rating plate. The photo is never stored. */
export async function POST(req: Request) {
  return withHousehold(async (ctx) => {
    const photo = await checkJpeg((await req.formData().catch(() => null))?.get("photo") ?? null);
    if (!photo) return fail("That photo couldn't be used. Try a different one.");
    return withReader(ctx, async () => {
      const r = await readLabel(ctx, { base64: Buffer.from(photo.bytes).toString("base64"), width: photo.width, height: photo.height }, req.signal);
      const cut = (s: string | null) => s?.trim().slice(0, 80) || null;
      const year = r.date_from !== "none" && r.made_year && r.made_year >= 1950 && r.made_year <= new Date().getFullYear() ? r.made_year : null;
      const month = r.made_month && r.made_month >= 1 && r.made_month <= 12 ? r.made_month : null;
      return {
        kind: r.kind === "other" ? null : r.kind, brand: cut(r.brand), model: cut(r.model), serial: cut(r.serial),
        made_on: year ? `${year}-${String(month ?? 7).padStart(2, "0")}-01` : null, date_from: r.date_from,
      };
    });
  });
}
