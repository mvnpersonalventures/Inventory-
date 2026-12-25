"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Trash2 } from "lucide-react";
import { api, messageOf } from "@/lib/client";
import { cn } from "@/lib/utils";

type Pin = { id: string; name: string; x: number; y: number; level: "low" | "watch" | "high" | null };
const DOT = { low: "bg-accent", watch: "bg-warning", high: "bg-danger" };

/** The real room. Appliances are links right where they stand. */
export function RoomPhotos({ room, photos }: { room: { id: string; name: string }; photos: { id: string; width: number; height: number; pins: Pin[] }[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function remove(id: string) {
    if (!confirm("Delete this photo? Appliances found in it are kept.")) return;
    setError(null);
    try { await api(`/api/photos/${id}`, "DELETE"); router.refresh(); } catch (e) { setError(messageOf(e)); }
  }

  if (photos.length === 0)
    return <Link href={`/house/photos?room=${room.id}`} className="btn-secondary w-full min-h-20"><Camera size={20} aria-hidden /> Add photos of this room</Link>;
  return (
    <section aria-label={`Photos of ${room.name}`} className="space-y-2">
      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
        {photos.map((p, i) => (
          <li key={p.id} className={cn("relative shrink-0 snap-center overflow-hidden rounded-2xl bg-border", photos.length > 1 ? "w-[88%]" : "w-full")} style={{ aspectRatio: `${p.width} / ${p.height}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- private, already sized for phones */}
            <img src={`/api/photos/${p.id}`} alt={`${room.name}, photo ${i + 1}`} className="size-full object-cover" loading={i ? "lazy" : undefined} />
            {p.pins.map((pin) => (
              <Link key={pin.id} href={`/assets/${pin.id}`} className="absolute flex items-center gap-1.5 rounded-full bg-black/70 py-2 pl-2.5 pr-3 text-sm font-medium text-white"
                style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%`, transform: `translate(${pin.x > 0.7 ? "-85%" : pin.x < 0.3 ? "-15%" : "-50%"}, -50%)` }}>
                <i className={cn("size-2.5 shrink-0 rounded-full ring-2 ring-white", DOT[pin.level ?? "low"])} aria-hidden />
                <span className="max-w-32 truncate">{pin.name}</span>
              </Link>
            ))}
            <button type="button" onClick={() => remove(p.id)} className="absolute right-2 top-2 grid size-10 place-items-center rounded-full bg-black/60 text-white" aria-label={`Delete photo ${i + 1}`}><Trash2 size={17} /></button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      <Link href={`/house/photos?room=${room.id}`} className="chip"><Camera size={16} aria-hidden /> Add photos</Link>
    </section>
  );
}
