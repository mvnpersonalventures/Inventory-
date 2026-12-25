/** Shrinks a photo on the device. Smaller images upload faster and cost less to read. */
export async function shrinkPhoto(file: File, maxSide = 1568): Promise<File> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error("This browser can't open that photo. Try a JPEG or take a new one."); }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Re-encoding also drops EXIF, so the photo's location never leaves the phone.
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
  if (!blob) throw new Error("Couldn't process that photo.");
  return new File([blob], `${crypto.randomUUID()}.jpg`, { type: "image/jpeg" });
}
