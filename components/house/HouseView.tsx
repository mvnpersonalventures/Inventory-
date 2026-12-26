"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { RotateCw } from "lucide-react";
import { bounds, floorName, iso, rotate, type Placed } from "@/lib/home/layout";
import type { RoomLayout } from "@/lib/house/space";
import { cn } from "@/lib/utils";

export type ViewRoom = Placed & {
  id: string;
  name: string;
  floor: number;
  /** Drives the floor colour: overdue or at-risk, due soon, or fine. */
  status: "ok" | "due" | "late";
  note: string | null;
  /** Appliances and fridges standing in the room. */
  objects: { id: string; kind: string; name: string; tall: boolean; status: "ok" | "due" | "late" }[];
  /** Real shape, doors, windows and furniture. */
  layout?: RoomLayout | null;
  /** The size is a guess, not a measurement. */
  estimated?: boolean;
  /** How the room really looks, from its photos. */
  look?: { floor: string | null; wall: string | null; material?: string | null; photo: string | null };
};

const WALL = 5;
const FILL = { ok: "rgb(var(--floor))", due: "rgb(var(--due))", late: "rgb(var(--late))" };
const OBJECT = { ok: "rgb(var(--accent))", due: "rgb(var(--warning))", late: "rgb(var(--danger))" };

const pts = (list: [number, number][]) => list.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

/** Paint back to front. `a` is behind `b` if it ends before `b` starts on either axis. */
function backToFront<T extends Placed>(rooms: T[]): T[] {
  const behind = (a: T, b: T) => a.x + a.w <= b.x || a.y + a.d <= b.y;
  const left = [...rooms].sort((a, b) => a.x + a.y - b.x - b.y);
  const out: T[] = [];
  while (left.length) {
    const i = left.findIndex((r) => left.every((o) => o === r || !behind(o, r) || behind(r, o)));
    out.push(...left.splice(Math.max(0, i), 1));
  }
  return out;
}

function Cuboid({ x, y, z, w, d, h, fill }: Placed & { z: number; h: number; fill: string }) {
  return (
    <g fill={fill}>
      <polygon points={pts([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)])} />
      <polygon points={pts([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)])} />
      <polygon points={pts([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)])} fill="#000" opacity={0.25} />
      <polygon points={pts([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)])} />
      <polygon points={pts([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)])} fill="#fff" opacity={0.3} />
    </g>
  );
}

/** Text that stays readable on a real floor colour, light or dark. */
function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r! * 0.299 + g! * 0.587 + b! * 0.114 > 140 ? "#16231f" : "#ffffff";
}

function Room({ room, z, real, photo, onOpen }: { room: ViewRoom; z: number; real: boolean; photo: boolean; onOpen?: (id: string) => void }) {
  const { x, y, w, d } = room;
  const floor = (real && room.look?.floor) || FILL[real ? "ok" : room.status];
  const wall = real ? room.look?.wall ?? null : null;
  const label = `${room.name}${room.note ? `, ${room.note}` : ""}`;
  const [px, py] = iso(x, y, z + WALL);
  const perRow = Math.max(1, Math.floor((w - 2) / 3));
  return (
    <Frame id={room.id} label={label} onOpen={onOpen}>
      <polygon
        points={pts([iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)])}
        fill={floor} stroke="rgb(var(--wall-side))" strokeWidth={0.25}
        className="transition-[filter] group-hover:brightness-95 group-active:brightness-90 group-focus-visible:stroke-[0.9] group-focus-visible:[stroke:rgb(var(--accent))]"
      />
      <polygon points={pts([iso(x, y, z), iso(x + w, y, z), iso(x + w, y, z + WALL), iso(x, y, z + WALL)])} fill={wall ?? "rgb(var(--wall))"} stroke="rgb(var(--floor))" strokeWidth={0.2} fillOpacity={wall ? 0.92 : 0.72} />
      {/* The projection is linear, so a photo maps onto the back wall exactly. */}
      {photo && room.look?.photo && <image href={room.look.photo} width={w - 0.6} height={WALL - 0.5} preserveAspectRatio="xMidYMid slice" transform={`matrix(0.866 0.5 0 1 ${px + 0.26} ${py + 0.4})`} />}
      <polygon points={pts([iso(x, y, z), iso(x, y + d, z), iso(x, y + d, z + WALL), iso(x, y, z + WALL)])} fill={wall ?? "rgb(var(--wall-side))"} stroke="rgb(var(--floor))" strokeWidth={0.2} fillOpacity={wall ? 0.92 : 0.72} />
      {wall && <polygon points={pts([iso(x, y, z), iso(x, y + d, z), iso(x, y + d, z + WALL), iso(x, y, z + WALL)])} opacity={0.12} />}
      {/* The photo already shows the real appliances. */}
      {!(photo && room.look?.photo) && room.objects.slice(0, perRow * Math.max(1, Math.floor((d - 2) / 6))).map((o, i) => (
        <Cuboid key={o.id} x={x + 1 + (i % perRow) * 3} y={y + 0.6 + Math.floor(i / perRow) * 3} z={z} w={2.2} d={2.2} h={o.tall ? 5 : 2.8} fill={OBJECT[o.status]} />
      ))}
    </Frame>
  );
}

function Frame({ id, label, onOpen, children }: { id: string; label: string; onOpen?: (id: string) => void; children: React.ReactNode }) {
  const props = { className: "group outline-none cursor-pointer", style: { outline: "none" }, "aria-label": label };
  if (!onOpen) return <Link href={`/areas/${id}`} {...props}>{children}</Link>;
  return <g role="button" tabIndex={0} onClick={() => onOpen(id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(id); } }} {...props}>{children}</g>;
}

/** Drawn after every wall on the floor, so a room in front never hides a name. */
function RoomLabel({ room, z, font, real }: { room: ViewRoom; z: number; font: number; real: boolean }) {
  const { x, y, w, d } = room;
  const words = room.name.split(" ");
  const fits = (s: string) => s.length * font * 0.56 < (w + d) * 0.866 * 0.8;
  const lines = fits(room.name) ? [room.name] : words;
  const showLabel = lines.every(fits) && lines.length * font * 1.1 < (w + d) * 0.5 * 0.8;
  const [cx, cy] = iso(x + w / 2, y + d / 2, z);
  if (!showLabel) return null;
  const floor = real ? room.look?.floor ?? null : null;
  return (
        <text x={cx} y={cy + font * (0.35 - (lines.length - 1) * 0.5) + (room.objects.length ? font * 0.6 : 0)} textAnchor="middle" fontSize={font} fontWeight={600} fill={floor ? inkOn(floor) : "rgb(var(--fg))"}
          stroke={floor ?? FILL[real ? "ok" : room.status]} strokeWidth={font * 0.25} strokeLinejoin="round" paintOrder="stroke" pointerEvents="none" aria-hidden>
          {lines.map((l, i) => <tspan key={i} x={cx} dy={i ? font : 0}>{l}</tspan>)}
          {real && room.status !== "ok" && <tspan fill={OBJECT[room.status]} dx={font * 0.3}>●</tspan>}
        </text>
  );
}

/** A flat drawing of the house, for the moment before the 3D model loads and for phones that can't show it. */
export function HouseView({ rooms, hasAttic, onOpen, legend }: { rooms: ViewRoom[]; hasAttic: boolean; onOpen?: (id: string) => void; legend?: boolean }) {
  const seen = rooms.some((r) => r.look);
  const [wantReal, setReal] = useState(true);
  const real = seen && wantReal;
  const floors = useMemo(() => [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b), [rooms]);
  const [picked, setFloor] = useState<number | "all">("all");
  // The floor someone picked can disappear while they edit.
  const floor = floors.length === 1 ? floors[0]! : picked !== "all" && !floors.includes(picked) ? "all" : picked;
  const [turns, setTurns] = useState(0);
  const shown = floor === "all" ? floors : floors.filter((f) => f === floor);

  const { layers, box } = useMemo(() => {
    const plan = bounds(rooms);
    const size = turns % 2 ? { w: plan.d, d: plan.w } : plan;
    // Lift each storey clear of the one below so every room stays reachable.
    const gap = (size.w + size.d) * 0.5 * 0.72 + WALL;
    const layers = shown.map((f, i) => ({
      floor: f, z: i * gap,
      rooms: backToFront(rooms.filter((r) => r.floor === f).map((r) => rotate(r, plan, turns))),
    }));
    const corners = layers.flatMap((l) => l.rooms.flatMap((r) => [
      iso(r.x, r.y, l.z + WALL), iso(r.x + r.w, r.y, l.z), iso(r.x, r.y + r.d, l.z), iso(r.x + r.w, r.y + r.d, l.z),
      iso(r.x + r.w, r.y, l.z + WALL), iso(r.x, r.y + r.d, l.z + WALL),
    ]));
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    const pad = 2;
    return {
      layers,
      box: { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 },
    };
    // `shown` is derived from `floor` and `floors`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms, turns, floor, floors]);

  const top = floors.at(-1)!;
  // While someone reviews a new house there is no work to show yet.
  const lookSwitch = seen && !onOpen && (
    <div className="inline-flex rounded-full border border-border bg-card p-1" role="group" aria-label="Colors">
      {([[true, "Real look"], [false, "What needs work"]] as const).map(([v, text]) => (
        <button key={text} type="button" aria-pressed={wantReal === v} onClick={() => setReal(v)} className={cn("min-h-9 rounded-full px-3 font-medium", wantReal === v ? "bg-accent text-on-accent" : "text-fg")}>{text}</button>
      ))}
    </div>
  );
  return (
    <div>
      <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="w-full max-h-[62dvh] select-none" role="group" aria-label="Your house. Choose a room to open it.">
        {layers.map((l) => (
          <g key={l.floor}>
            {l.rooms.map((r) => <Room key={r.id} room={r} z={l.z} real={real} photo={real && floor !== "all"} onOpen={onOpen} />)}
            {l.rooms.map((r) => <RoomLabel key={r.id} room={r} z={l.z} font={box.w / (floor === "all" ? 32 : 28)} real={real} />)}
          </g>
        ))}
      </svg>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex flex-1 gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Floor">
          {floors.length === 1 && lookSwitch}
          {floors.length > 1 && (
            <button type="button" className={cn("chip", floor === "all" && "chip-on")} aria-pressed={floor === "all"} onClick={() => setFloor("all")}>All</button>
          )}
          {floors.length > 1 && [...floors].reverse().map((f) => (
            <button type="button" key={f} className={cn("chip", floor === f && "chip-on")} aria-pressed={floor === f} onClick={() => setFloor(f)}>
              {floorName(f, top, hasAttic)}
            </button>
          ))}
        </div>
        <button type="button" className="chip px-3" onClick={() => setTurns((t) => (t + 1) % 4)} aria-label="Turn the house"><RotateCw size={18} /></button>
      </div>
      {((legend && !real) || (seen && floors.length > 1)) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          {floors.length > 1 && lookSwitch}
          {legend && !real && ([["Due soon", "rgb(var(--due))"], ["Overdue", "rgb(var(--late))"], ["Appliance", "rgb(var(--accent))"]] as const).map(([text, color]) => (
            <span key={text} className="flex items-center gap-1.5"><i className="size-3 rounded-sm border border-border" style={{ background: color }} />{text}</span>
          ))}
        </div>
      )}
    </div>
  );
}
