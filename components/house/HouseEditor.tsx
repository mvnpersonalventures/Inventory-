"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Plus } from "lucide-react";
import { AREA_ICON_OPTIONS } from "@/components/areas/icons";
import { Sheet } from "@/components/ui/Sheet";
import { api, messageOf } from "@/lib/client";
import { bounds, floorName, type Placed } from "@/lib/home/layout";
import { clash, corners, onPlan } from "@/lib/house/space";
import type { Area } from "@/lib/home/load";
import { cn } from "@/lib/utils";

type Geometry = Placed & { floor: number };
type PlacedArea = Area & Geometry;
const isPlaced = (a: Area): a is PlacedArea => a.floor !== null;
const MARGIN = 14;
const half = (v: number) => Math.round(v * 2) / 2;

type Drag = { id: string; mode: "move" | "resize"; startX: number; startY: number; from: Geometry; at: Geometry; moved: boolean };

export function HouseEditor({ initial }: { initial: Area[] }) {
  const router = useRouter();
  const svg = useRef<SVGSVGElement>(null);
  const [areas, setAreas] = useState(initial);
  const [floor, setFloor] = useState(0);
  const [selectedId, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const placed = areas.filter(isPlaced);
  const floors = [...new Set([0, ...placed.map((a) => a.floor), floor])].sort((a, b) => a - b);
  const top = Math.max(...floors);
  const hasAttic = placed.some((a) => a.floor === top && a.name === "Attic");
  const here = placed.filter((a) => a.floor === floor);
  const below = placed.filter((a) => a.floor === floor - 1);
  const size = bounds(placed);
  const view = { w: size.w + MARGIN, d: size.d + MARGIN };
  const selected = areas.find((a) => a.id === selectedId) ?? null;
  const unplaced = areas.filter((a) => !isPlaced(a) && a.kind !== "storage");
  const storage = areas.filter((a) => a.kind === "storage");

  const clashes = (id: string, g: Geometry) => placed.some((o) => o.id !== id && o.floor === g.floor && clash(o, { ...g, layout: areas.find((a) => a.id === id)?.layout }));

  async function save(id: string, patch: { name?: string; icon?: string; parent_id?: string | null; geometry?: Geometry | null; size_estimated?: boolean; floor_color?: string; wall_color?: string }) {
    const before = areas;
    const { geometry, ...rest } = patch;
    const flat = geometry === undefined ? {} : geometry ?? { floor: null, x: null, y: null, w: null, d: null };
    setAreas((list) => list.map((a) => (a.id === id ? { ...a, ...rest, ...flat } : a)));
    setError(null);
    try {
      await api(`/api/areas/${id}`, "PATCH", patch);
      router.refresh();
    } catch (e) {
      setAreas(before);
      setError(messageOf(e));
    }
  }

  function place(id: string, geometry: Geometry) {
    if (clashes(id, geometry)) return setError("Rooms can't overlap. Make space first.");
    const old = placed.find((a) => a.id === id);
    // Once someone sets a size, it is no longer a guess.
    void save(id, { geometry, ...(old && (old.w !== geometry.w || old.d !== geometry.d) ? { size_estimated: false } : {}) });
  }

  /** First free spot on this floor for a new room. */
  function freeSpot(w: number, d: number): Geometry {
    for (let y = 0; y <= size.d; y += 2)
      for (let x = 0; x <= size.w; x += 2)
        if (!here.some((o) => clash(o, { x, y, w, d }))) return { floor, x, y, w, d };
    return { floor, x: size.w, y: 0, w, d };
  }

  function toFeet(e: React.PointerEvent) {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * view.w, y: ((e.clientY - r.top) / r.height) * view.d };
  }

  function down(e: React.PointerEvent, a: PlacedArea, mode: Drag["mode"]) {
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    const p = toFeet(e);
    const from = { floor: a.floor, x: a.x, y: a.y, w: a.w, d: a.d };
    setSelected(a.id);
    setDrag({ id: a.id, mode, startX: p.x, startY: p.y, from, at: from, moved: false });
  }

  function move(e: React.PointerEvent) {
    if (!drag) return;
    const p = toFeet(e);
    const dx = half(p.x - drag.startX);
    const dy = half(p.y - drag.startY);
    const f = drag.from;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const at = drag.mode === "move"
      ? { ...f, x: clamp(f.x + dx, 0, view.w - f.w), y: clamp(f.y + dy, 0, view.d - f.d) }
      : { ...f, w: clamp(f.w + dx, 3, view.w - f.x), d: clamp(f.d + dy, 3, view.d - f.y) };
    setDrag({ ...drag, at, moved: drag.moved || dx !== 0 || dy !== 0 });
  }

  function up() {
    if (drag?.moved) place(drag.id, drag.at);
    setDrag(null);
  }

  /** Same edits without dragging, for keyboards and small fingers. */
  function key(e: React.KeyboardEvent, a: PlacedArea) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(a.id); }
    if (!step) return;
    e.preventDefault();
    const g = { floor: a.floor, x: Math.max(0, a.x + step[0]!), y: Math.max(0, a.y + step[1]!), w: a.w, d: a.d };
    place(a.id, g);
  }

  const [removing, setRemoving] = useState<Area | null>(null);
  async function remove(a: Area, to: string | null) {
    try {
      await api(`/api/areas/${a.id}${to ? `?move_to=${to}` : ""}`, "DELETE");
      setAreas((list) => list.filter((x) => x.id !== a.id).map((x) => (x.parent_id === a.id ? { ...x, parent_id: to } : x)));
      setSelected(null);
      setRemoving(null);
      router.refresh();
    } catch (e) { setError(messageOf(e)); }
  }

  async function startOver() {
    if (!confirm("Clear the floor plan and build it again? Your rooms, photos and everything in them are kept.")) return;
    try { await api("/api/house", "DELETE"); router.refresh(); } catch (e) { setError(messageOf(e)); }
  }

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1>Floor plan</h1>
          <p className="text-muted text-sm mt-1">Drag a room to move it. Drag its corner to resize.</p>
        </div>
        <Link href="/" className="btn-primary">Done</Link>
      </header>

      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Floor">
        {[...floors].reverse().map((f) => (
          <button key={f} type="button" aria-pressed={f === floor} className={cn("chip", f === floor && "chip-on")} onClick={() => { setFloor(f); setSelected(null); }}>
            {floorName(f, top, hasAttic)}
          </button>
        ))}
        {top < 6 && !hasAttic && <button type="button" className="chip text-muted" onClick={() => setFloor(top + 1)}>Add floor</button>}
      </div>

      <svg ref={svg} viewBox={`0 0 ${view.w} ${view.d}`} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} onPointerDown={() => setSelected(null)}
        className="w-full rounded-2xl border border-border bg-card" aria-label="Floor plan">
        <defs>
          <pattern id="grid" width={5} height={5} patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="rgb(var(--border))" strokeWidth={0.12} /></pattern>
        </defs>
        <rect width={view.w} height={view.d} fill="url(#grid)" />
        {below.map((a) => <polygon key={a.id} points={onPlan(a).map((p) => p.join()).join(" ")} fill="none" stroke="rgb(var(--border))" strokeWidth={0.3} strokeDasharray="1 1" />)}
        {here.map((a) => {
          const g = drag?.id === a.id ? drag.at : a;
          const bad = drag?.id === a.id && clashes(a.id, g);
          const on = a.id === selectedId;
          const lines = a.name.length * view.w * 0.02 > g.w ? a.name.split(" ") : [a.name];
          const font = Math.min(view.w / 30, (g.w * 1.6) / Math.max(4, ...lines.map((l) => l.length)));
          const top = g.y + g.d / 2 + font * (0.6 - lines.length * 0.5);
          return (
            <g key={a.id}>
              <polygon points={corners({ ...g, layout: a.layout }).map(([x, y]) => `${g.x + x},${g.y + y}`).join(" ")} tabIndex={0} role="button" aria-label={`${a.name}, ${g.w} by ${g.d} feet`} aria-pressed={on}
                onPointerDown={(e) => down(e, a, "move")} onKeyDown={(e) => key(e, a)}
                fill={bad ? "rgb(var(--late))" : on ? "rgb(var(--accent) / 0.18)" : "rgb(var(--floor))"}
                stroke={on ? "rgb(var(--accent))" : "rgb(var(--wall-side))"} strokeWidth={on ? 0.5 : 0.35} className="cursor-move touch-none focus-visible:[stroke:rgb(var(--fg))]" style={{ outline: "none" }} />
              <text y={top} fontSize={font} textAnchor="middle" fontWeight={600} fill="rgb(var(--fg))" pointerEvents="none">
                {lines.map((l, i) => <tspan key={i} x={g.x + g.w / 2} dy={i ? font * 1.05 : 0}>{l}</tspan>)}
              </text>
              <text x={g.x + g.w / 2} y={top + font * lines.length * 1.05} fontSize={font * 0.8} textAnchor="middle" fill="rgb(var(--muted))" pointerEvents="none">{a.size_estimated && drag?.id !== a.id ? "~" : ""}{g.w} × {g.d} ft</text>
              {on && (
                <g onPointerDown={(e) => down(e, a, "resize")} className="cursor-nwse-resize touch-none">
                  <circle cx={g.x + g.w} cy={g.y + g.d} r={view.w / 16} fill="transparent" />
                  <circle cx={g.x + g.w} cy={g.y + g.d} r={view.w / 50} fill="rgb(var(--accent))" stroke="rgb(var(--card))" strokeWidth={0.4} />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}

      {selected && (
        <section className="card space-y-3" aria-label={`Edit ${selected.name}`} key={selected.id}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="room-name">Name</label>
              <input id="room-name" className="input" maxLength={40} defaultValue={selected.name}
                onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== selected.name) void save(selected.id, { name }); else e.target.value = selected.name; }} />
            </div>
            <div>
              <label className="label" htmlFor="room-icon">Type</label>
              <select id="room-icon" className="input" value={selected.icon} onChange={(e) => save(selected.id, { icon: e.target.value })}>
                {AREA_ICON_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            {isPlaced(selected) && (["w", "d"] as const).map((k) => (
              <div key={k}>
                <label className="label" htmlFor={`room-${k}`}>{k === "w" ? "Width (ft)" : "Depth (ft)"}</label>
                <input id={`room-${k}`} className="input" type="number" inputMode="decimal" step={0.5} min={2} max={200} defaultValue={selected[k]} key={selected[k]}
                  onBlur={(e) => { const v = half(Number(e.target.value)); if (v >= 2 && v <= 200 && v !== selected[k]) place(selected.id, { floor: selected.floor, x: selected.x, y: selected.y, w: selected.w, d: selected.d, [k]: v }); }} />
              </div>
            ))}
            {isPlaced(selected) && (
              <div className="col-span-2">
                <label className="label" htmlFor="room-floor">Floor</label>
                <select id="room-floor" className="input" value={selected.floor}
                  onChange={(e) => { const f = Number(e.target.value); const g = { x: selected.x, y: selected.y, w: selected.w, d: selected.d, floor: f }; if (!clashes(selected.id, g)) setFloor(f); place(selected.id, g); }}>
                  {[...new Set([...floors, Math.min(6, top + 1), Math.max(-2, floors[0]! - 1)])].sort((a, b) => b - a).map((f) => <option key={f} value={f}>{floorName(f, top, hasAttic)}</option>)}
                </select>
              </div>
            )}
            {isPlaced(selected) && ([["floor_color", "Floor color"], ["wall_color", "Wall color"]] as const).map(([k, label]) => (
              <div key={k}>
                <label className="label" htmlFor={k}>{label}</label>
                <input id={k} type="color" className="input h-11 p-1" defaultValue={selected[k] ?? "#d8d2c4"} onBlur={(e) => { if (e.target.value !== (selected[k] ?? "#d8d2c4")) void save(selected.id, { [k]: e.target.value }); }} />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Link href={`/areas/${selected.id}`} className="btn-secondary flex-1">Open room</Link>
            <button type="button" className="btn-danger" onClick={() => { setError(null); setRemoving(selected); }}>Delete</button>
          </div>
        </section>
      )}

      {unplaced.length > 0 && (
        <section className="space-y-2">
          <h2>Not on the plan yet</h2>
          <ul className="rows">
            {unplaced.map((a) => (
              <li key={a.id} className="row justify-between">
                {a.name}
                <span className="flex gap-2">
                  <button type="button" className="btn-secondary" onClick={() => { place(a.id, freeSpot(10, 10)); setSelected(a.id); }}>Place here</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {storage.length > 0 && (
        <section className="space-y-2">
          <h2>Fridges and storage</h2>
          <ul className="rows">
            {storage.map((a) => (
              <li key={a.id} className="row justify-between">
                <Link href={`/areas/${a.id}`} className="min-w-0 truncate">{a.name}</Link>
                <select className="input w-40 shrink-0" aria-label={`Room for ${a.name}`} value={a.parent_id ?? ""} onChange={(e) => save(a.id, { parent_id: e.target.value || null })}>
                  <option value="">No room</option>
                  {areas.filter((r) => r.kind !== "storage").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1" onClick={() => setAdding(true)}><Plus size={18} /> Add room</button>
        <Link href="/house/photos" className="btn-secondary flex-1"><Camera size={18} aria-hidden /> Add photos</Link>
        <button type="button" className="btn text-muted" onClick={startOver}>Start over</button>
      </div>

      {removing && (
        <Sheet title={`Delete ${removing.name}?`} onClose={() => setRemoving(null)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void remove(removing, (new FormData(e.currentTarget).get("to") as string) || null); }}>
            <div><label className="label" htmlFor="move-to">Move what&apos;s in it to</label>
              <select id="move-to" name="to" className="input" defaultValue={removing.parent_id ?? areas.find((a) => a.id !== removing.id && a.kind === removing.kind)?.id ?? ""}>
                {areas.filter((a) => a.id !== removing.id && (removing.kind === "storage" || a.kind !== "storage")).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                <option value="">Nowhere. Delete its inventory too</option>
              </select></div>
            <p className="text-sm text-muted">Photos of this room are deleted.</p>
            {error && <p role="alert" className="text-danger text-sm">{error}</p>}
            <button className="btn-danger w-full">Delete room</button>
          </form>
        </Sheet>
      )}

      {adding && (
        <Sheet title="Add to your house" onClose={() => setAdding(false)}>
          <AddArea rooms={areas.filter((a) => a.kind !== "storage")} freeSpot={freeSpot} onAdded={(a) => { setAreas((l) => [...l, a]); setSelected(a.id); setAdding(false); router.refresh(); }} />
        </Sheet>
      )}
    </div>
  );
}

function AddArea({ rooms, freeSpot, onAdded }: { rooms: Area[]; freeSpot: (w: number, d: number) => Geometry; onAdded: (a: Area) => void }) {
  const [kind, setKind] = useState<"room" | "outdoor" | "storage">("room");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      onAdded(await api<Area>("/api/areas", "POST", {
        name: f.get("name"), kind,
        icon: kind === "storage" ? f.get("icon") : kind === "outdoor" ? "tree" : f.get("icon"),
        parent_id: kind === "storage" ? f.get("parent") || null : null,
        geometry: kind === "storage" ? null : freeSpot(12, 10),
      }));
    } catch (e) { setError(messageOf(e)); }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex gap-2" role="group" aria-label="Kind">
        {([["room", "Room"], ["storage", "Fridge or storage"], ["outdoor", "Outdoor area"]] as const).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={kind === k} className={cn("chip", kind === k && "chip-on")} onClick={() => setKind(k)}>{label}</button>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="new-name">Name</label>
        <input id="new-name" name="name" className="input" required maxLength={40} placeholder={kind === "storage" ? "Garage freezer" : kind === "outdoor" ? "Back deck" : "Home office"} />
      </div>
      {kind !== "outdoor" && (
        <div key={kind}>
          <label className="label" htmlFor="new-icon">Type</label>
          <select id="new-icon" name="icon" className="input" defaultValue={kind === "storage" ? "refrigerator" : "box"}>
            {AREA_ICON_OPTIONS.filter((o) => (kind === "storage" ? ["refrigerator", "archive"].includes(o.value) : o.value !== "refrigerator")).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      )}
      {kind === "storage" && (
        <div>
          <label className="label" htmlFor="new-parent">Which room is it in?</label>
          <select id="new-parent" name="parent" className="input">{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        </div>
      )}
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      <button className="btn-primary w-full">Add</button>
    </form>
  );
}
