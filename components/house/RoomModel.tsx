"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { House3D, type ThingChange } from "@/components/house/House3D";
import type { ViewRoom } from "@/components/house/HouseView";
import { api, messageOf } from "@/lib/client";
import { FACES, OUTSIDE, type RoomLayout } from "@/lib/house/space";

const CLOCKWISE = { up: "right", right: "down", down: "left", left: "up" } as const satisfies Record<(typeof FACES)[number], (typeof FACES)[number]>;

/** One room in 3D, where what's in it can be put right. */
export function RoomModel({ room }: { room: ViewRoom }) {
  const router = useRouter();
  const [draft, setDraft] = useState<RoomLayout | null>(null);
  const [saved, setSaved] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rooms = useMemo(() => [{ ...room, layout: draft ?? room.layout }], [room, draft]);

  function change(index: number, by: ThingChange) {
    const l = draft ?? room.layout!;
    const keep = (v: number, size: number, max: number) => Math.round(Math.min(Math.max(v, 0), Math.max(0, max - size)) * 10) / 10;
    setSaved(false);
    setDraft({
      ...l,
      things: l.things.flatMap((t, i) => {
        if (i !== index) return [t];
        if (by === "remove") return [];
        const outside = OUTSIDE.has(t.kind);
        const next = by === "turn" ? { ...t, faces: CLOCKWISE[t.faces], x: t.x + (t.w - t.d) / 2, y: t.y + (t.d - t.w) / 2, w: t.d, d: t.w } : { ...t, x: t.x + by.dx, y: t.y + by.dy };
        return [outside ? next : { ...next, x: keep(next.x, next.w, l.w), y: keep(next.y, next.d, l.d) }];
      }),
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    try { await api(`/api/areas/${room.id}`, "PATCH", { layout: draft }); setSaved(true); router.refresh(); }
    catch (e) { setError(messageOf(e)); }
    setBusy(false);
  }

  return (
    <section aria-label="3D model" className="space-y-3">
      <House3D rooms={rooms} hasAttic={false} only={room.id} onThing={room.layout ? change : undefined} />
      {room.layout && saved && room.layout.things.length > 0 && <p className="text-sm text-muted">Drag to look around. Tap something to see its size, move it or remove it.</p>}
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      {!saved && <div className="flex gap-3"><button type="button" className="btn-secondary" disabled={busy} onClick={() => { setDraft(null); setSaved(true); }}>Undo changes</button><button type="button" className="btn-primary flex-1" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save room"}</button></div>}
    </section>
  );
}
