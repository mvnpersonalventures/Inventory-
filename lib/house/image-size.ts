/**
 * Claude shrinks images over these limits before reading them, which would
 * silently shift every coordinate it returns. Sending images that already fit
 * keeps the positions of rooms and appliances exact.
 * Limits are for Claude 4.7 and later, which HOUSE_MODEL must be.
 */
const MAX_EDGE = 2576;
const MAX_TOKENS = 4784;

export function fitsReader(w: number, h: number): boolean {
  const cw = Math.ceil(w / 28);
  const ch = Math.ceil(h / 28);
  return cw * 28 <= MAX_EDGE && ch * 28 <= MAX_EDGE && cw * ch <= MAX_TOKENS;
}

/** Largest size with the same shape that the reader takes as is. */
export function readerSize(w: number, h: number): { w: number; h: number } {
  if (fitsReader(w, h)) return { w, h };
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fitsReader(Math.max(1, Math.round(w * mid)), Math.max(1, Math.round(h * mid)))) lo = mid;
    else hi = mid;
  }
  return { w: Math.max(1, Math.round(w * lo)), h: Math.max(1, Math.round(h * lo)) };
}

/** Real pixel size from a JPEG's own header, or null if it isn't a JPEG. */
export function jpegSize(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker === 0xff) { i++; continue; }
    // Start-of-frame markers, minus the three that share the range.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const h = (b[i + 5]! << 8) | b[i + 6]!;
      const w = (b[i + 7]! << 8) | b[i + 8]!;
      return w && h ? { w, h } : null;
    }
    i += 2 + ((b[i + 2]! << 8) | b[i + 3]!);
  }
  return null;
}
