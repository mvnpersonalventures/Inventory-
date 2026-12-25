import { readerSize } from "@/lib/house/image-size";

async function open(file: File): Promise<ImageBitmap> {
  try { return await createImageBitmap(file); }
  catch { throw new Error("This browser can't open that photo. Try a JPEG or take a new one."); }
}

/** Re-encoding also drops EXIF, so the photo's location never leaves the phone. */
async function encode(bitmap: ImageBitmap, w: number, h: number, quality = 0.82): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d")!;
  // Screenshots can be transparent, which JPEG would turn black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
  if (!blob) throw new Error("Couldn't process that photo.");
  return new File([blob], `${crypto.randomUUID()}.jpg`, { type: "image/jpeg" });
}

const within = (b: ImageBitmap, side: number) => { const s = Math.min(1, side / Math.max(b.width, b.height)); return [b.width * s, b.height * s] as const; };

/** Shrinks a photo on the device. Smaller images upload faster and cost less to read. */
export async function shrinkPhoto(file: File, maxSide = 1568): Promise<File> {
  const bitmap = await open(file);
  try { return await encode(bitmap, ...within(bitmap, maxSide)); } finally { bitmap.close(); }
}

/** A photo of the house plus a thumbnail. Plans keep all the detail the reader can use. */
export async function preparePhoto(file: File, plan: boolean): Promise<{ photo: File; thumb: File }> {
  const bitmap = await open(file);
  try {
    const best = readerSize(bitmap.width, bitmap.height);
    return { photo: plan ? await encode(bitmap, best.w, best.h, 0.88) : await encode(bitmap, ...within(bitmap, 1568)), thumb: await encode(bitmap, ...within(bitmap, 480), 0.75) };
  } finally { bitmap.close(); }
}
