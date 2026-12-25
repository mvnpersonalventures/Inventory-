"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Images, X } from "lucide-react";
import { ReviewList, type Decision, type Detection } from "@/components/scan/ReviewList";
import { api, messageOf } from "@/lib/client";
import { shrinkPhoto } from "@/lib/photo";
import { createClient } from "@/lib/supabase/browser";

const MAX_PHOTOS = 8;
type Photo = { id: string; preview: string; file: File };

export function ScanFlow({ areaId, householdId }: { areaId: string; householdId: string }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ scan_id: string; detections: Detection[] } | null>(null);

  async function add(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS - photos.length);
    e.target.value = ""; // let the same photo be picked again
    setError(null);
    for (const f of files) {
      try {
        const file = await shrinkPhoto(f);
        setPhotos((p) => [...p, { id: file.name, preview: URL.createObjectURL(file), file }]);
      } catch (err) { setError(messageOf(err)); }
    }
  }

  function remove(p: Photo) {
    URL.revokeObjectURL(p.preview);
    setPhotos((list) => list.filter((x) => x.id !== p.id));
  }

  async function scan() {
    setError(null);
    setStep("Uploading photos");
    try {
      const bucket = createClient().storage.from("scan-photos");
      const folder = `${householdId}/${crypto.randomUUID()}`;
      const photo_paths = await Promise.all(photos.map(async (p) => {
        const path = `${folder}/${p.file.name}`;
        const { error } = await bucket.upload(path, p.file, { contentType: "image/jpeg" });
        if (error) throw new Error("Couldn't upload your photos. Check your connection.");
        return path;
      }));
      setStep("Reading labels");
      setResult(await api("/api/scan", "POST", { area_id: areaId, photo_paths }));
    } catch (e) { setError(messageOf(e)); }
    setStep(null);
  }

  async function submit(decisions: Decision[], mode: "count" | "add") {
    try {
      await api("/api/scan/accept", "POST", { scan_id: result!.scan_id, decisions, mode });
      router.push(`/areas/${areaId}`);
      router.refresh();
    } catch (e) { setError(messageOf(e)); }
  }

  if (result) return <>{error && <p role="alert" className="text-danger pb-3">{error}</p>}<ReviewList detections={result.detections} onSubmit={submit} /></>;

  const full = photos.length >= MAX_PHOTOS || step !== null;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <label className={`btn-secondary min-h-24 flex-col cursor-pointer ${full ? "opacity-50 pointer-events-none" : ""}`}>
          <Camera size={26} aria-hidden /> Take photo
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={add} disabled={full} />
        </label>
        <label className={`btn-secondary min-h-24 flex-col cursor-pointer ${full ? "opacity-50 pointer-events-none" : ""}`}>
          <Images size={26} aria-hidden /> Choose photos
          <input type="file" accept="image/*" multiple className="sr-only" onChange={add} disabled={full} />
        </label>
      </div>
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <li key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, nothing to optimise */}
              <img src={p.preview} alt={`Photo ${i + 1}`} className="w-full aspect-square object-cover rounded-xl" />
              {!step && <button type="button" onClick={() => remove(p)} className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-black/60 text-white" aria-label={`Remove photo ${i + 1}`}><X size={18} /></button>}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
      <button type="button" className="btn-primary w-full" onClick={scan} disabled={photos.length === 0 || step !== null}>
        {step ? <span role="status" className="animate-pulse">{step}…</span> : photos.length ? `Find items in ${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : "Add a photo to start"}
      </button>
    </div>
  );
}
