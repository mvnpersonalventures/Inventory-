/**
 * Picks still pictures out of a walkthrough video, on the phone. The video
 * itself is never uploaded: it is large, and it holds far more than is needed.
 */
import { shrinkPhoto } from "@/lib/photo";

const SMALL = 160;

/** Higher means sharper. Motion blur wipes out the differences between neighbouring pixels. */
export function sharpness(gray: Float32Array | number[], w: number, h: number): number {
  let sum = 0, squares = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - w]! - gray[i + w]!;
    sum += v; squares += v * v; n++;
  }
  return n ? squares / n - (sum / n) ** 2 : 0;
}

const once = (el: HTMLVideoElement, good: string, ms: number) => new Promise<void>((done, fail) => {
  const end = (f: () => void) => () => { clearTimeout(timer); el.removeEventListener(good, ok); el.removeEventListener("error", bad); f(); };
  const ok = end(done), bad = end(() => fail(new Error("unreadable"))), timer = setTimeout(bad, ms);
  el.addEventListener(good, ok);
  el.addEventListener("error", bad);
});

/** The sharpest still from each stretch of the video, in order. */
export async function stillsFrom(file: File, most: number, progress: (done: number, of: number) => void): Promise<File[]> {
  const video = document.createElement("video"), url = URL.createObjectURL(file);
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const ready = once(video, "loadeddata", 30_000);
    video.src = url;
    video.load();
    await ready;
    // Some recordings only learn their length once they have been read to the end.
    if (!Number.isFinite(video.duration)) { const s = once(video, "seeked", 30_000); video.currentTime = 1e7; await s; }
    const length = Number.isFinite(video.duration) ? video.duration : video.currentTime;
    if (length < 2) throw new Error("short");
    const count = Math.max(6, Math.min(most, Math.round(length * 0.7))), tries = 3;
    const [w, h] = [video.videoWidth, video.videoHeight], scale = Math.min(1, 1568 / Math.max(w, h));
    const best = document.createElement("canvas"), tiny = document.createElement("canvas");
    best.width = Math.round(w * scale); best.height = Math.round(h * scale);
    tiny.width = SMALL; tiny.height = Math.max(3, Math.round((SMALL * h) / w));
    const big = best.getContext("2d")!, look = tiny.getContext("2d", { willReadFrequently: true })!;
    const out: File[] = [];
    for (let i = 0; i < count; i++) {
      let top = -1;
      for (let t = 0; t < tries; t++) {
        const seeked = once(video, "seeked", 15_000);
        video.currentTime = Math.min(length - 0.05, ((i + (t + 0.5) / tries) * length) / count);
        await seeked;
        look.drawImage(video, 0, 0, tiny.width, tiny.height);
        const px = look.getImageData(0, 0, tiny.width, tiny.height).data, gray = new Float32Array(tiny.width * tiny.height);
        for (let k = 0; k < gray.length; k++) gray[k] = px[k * 4]! * 0.3 + px[k * 4 + 1]! * 0.59 + px[k * 4 + 2]! * 0.11;
        const s = sharpness(gray, tiny.width, tiny.height);
        if (s > top) { top = s; big.drawImage(video, 0, 0, best.width, best.height); }
      }
      const blob = await new Promise<Blob | null>((done) => best.toBlob(done, "image/jpeg", 0.82));
      if (blob) out.push(new File([blob], `${crypto.randomUUID()}.jpg`, { type: "image/jpeg" }));
      progress(i + 1, count);
    }
    return out;
  } catch (e) {
    throw new Error(e instanceof Error && e.message === "short" ? "That video is too short. Walk through each room for a few seconds." : "This browser can't open that video. Try it on the phone that filmed it, or use photos.");
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** A still and its thumbnail, ready to upload. */
export const asPhoto = async (still: File): Promise<{ photo: File; thumb: File }> => ({ photo: still, thumb: await shrinkPhoto(still, 480) });
