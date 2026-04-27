import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ScanImage } from "@/lib/scan/run";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024;

function detectMime(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return null;
}

/**
 * Downloads photos from the private storage bucket using the service role,
 * verifies content-type via magic bytes, and returns base64-encoded payloads
 * suitable for Anthropic's image content blocks.
 */
export async function fetchPhotosForScan(
  householdId: string,
  storagePaths: string[],
): Promise<ScanImage[]> {
  const supabase = createAdminClient();
  const out: ScanImage[] = [];
  for (const path of storagePaths) {
    // Reject any path that doesn't begin with this household's id — defense in depth
    // even though the storage RLS policy already enforces it for client uploads.
    if (!path.startsWith(`${householdId}/`)) {
      throw new Error("photo path outside household scope");
    }
    const { data, error } = await supabase.storage.from("scan-photos").download(path);
    if (error || !data) throw new Error(`Failed to fetch ${path}: ${error?.message}`);
    const buf = new Uint8Array(await data.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new Error(`${path} exceeds ${MAX_BYTES} bytes`);
    const mime = detectMime(buf);
    if (!mime || !ALLOWED.has(mime)) throw new Error(`${path} is not a supported image type`);
    const base64 = Buffer.from(buf).toString("base64");
    out.push({ mediaType: mime, base64 });
  }
  return out;
}
