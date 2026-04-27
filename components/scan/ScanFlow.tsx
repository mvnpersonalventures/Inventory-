"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Trash2, Loader2 } from "lucide-react";
import imageCompression from "browser-image-compression";
import { v4 as uuid } from "uuid";
import { createClient } from "@/lib/supabase/browser";
import { ReviewList, type Detection, type Decision } from "@/components/scan/ReviewList";

const MAX_PHOTOS = 8;

type Photo = { id: string; preview: string; file: File; storagePath?: string };

export function ScanFlow({ areaId, householdId }: { areaId: string; householdId: string }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[] | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files) return;
    setError(null);
    const next: Photo[] = [];
    for (const file of Array.from(files)) {
      if (photos.length + next.length >= MAX_PHOTOS) break;
      try {
        // Downscale to max 1568px and re-encode as JPEG (token-cost optimization).
        const compressed = await imageCompression(file, {
          maxSizeMB: 1.5,
          maxWidthOrHeight: 1568,
          useWebWorker: true,
          fileType: "image/jpeg",
          initialQuality: 0.8,
        });
        next.push({
          id: uuid(),
          preview: URL.createObjectURL(compressed),
          file: new File([compressed], `${uuid()}.jpg`, { type: "image/jpeg" }),
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to process image");
      }
    }
    setPhotos((p) => [...p, ...next]);
  }

  function removePhoto(id: string) {
    setPhotos((p) => p.filter((x) => x.id !== id));
  }

  async function startScan() {
    if (photos.length === 0) return;
    setError(null);
    setUploading(true);
    const supabase = createClient();
    const scanIdLocal = uuid();
    const paths: string[] = [];
    try {
      for (const photo of photos) {
        const path = `${householdId}/${scanIdLocal}/${photo.file.name}`;
        const { error } = await supabase.storage
          .from("scan-photos")
          .upload(path, photo.file, { contentType: "image/jpeg", upsert: false });
        if (error) throw new Error(error.message);
        paths.push(path);
      }
    } catch (e) {
      setUploading(false);
      setError(e instanceof Error ? e.message : "Upload failed");
      return;
    }
    setUploading(false);
    setScanning(true);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": scanIdLocal },
        body: JSON.stringify({ area_id: areaId, photo_paths: paths, idempotency_key: scanIdLocal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Scan failed");
      setDetections(data.detections);
      setScanId(data.scan_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setScanning(false);
    }
  }

  async function submitReview(decisions: Decision[]) {
    if (!scanId) return;
    const res = await fetch("/api/scan/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scan_id: scanId, decisions }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error ?? "Save failed");
      return;
    }
    router.push(`/areas/${areaId}`);
    router.refresh();
  }

  if (detections) {
    return <ReviewList detections={detections} onSubmit={submitReview} />;
  }

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        capture="environment"
        multiple
        className="sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />

      <div className="grid grid-cols-3 gap-2">
        {photos.map((p) => (
          // eslint-disable-next-line @next/next/no-img-element
          <div key={p.id} className="relative">
            <img src={p.preview} alt="captured" className="w-full aspect-square object-cover rounded-xl" />
            <button
              type="button"
              onClick={() => removePhoto(p.id)}
              className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1"
              aria-label="Remove photo"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="aspect-square rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-1 text-muted hover:text-fg hover:border-accent"
          >
            <Camera size={24} />
            <span className="text-xs">Add</span>
          </button>
        )}
      </div>

      {error && <p className="text-danger text-sm">{error}</p>}

      <button
        className="btn-primary w-full"
        onClick={startScan}
        disabled={photos.length === 0 || uploading || scanning}
      >
        {uploading ? (
          <><Loader2 className="animate-spin" size={18} /> Uploading…</>
        ) : scanning ? (
          <><Loader2 className="animate-spin" size={18} /> Identifying items…</>
        ) : (
          `Scan ${photos.length || ""} photo${photos.length === 1 ? "" : "s"}`
        )}
      </button>

      <p className="text-xs text-muted">
        Photos are downscaled on-device before upload. Originals never leave your phone.
      </p>
    </div>
  );
}
