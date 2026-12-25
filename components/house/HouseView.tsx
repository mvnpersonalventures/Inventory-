"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { RotateCw } from "lucide-react";
import { bounds, floorName, iso, rotate, type Placed } from "@/lib/home/layout";
import { cn } from "@/lib/utils";

export type ViewRoom = Placed & {
  id: string;
  name: string;
  floor: number;
  /** Drives the floor colour: overdue or at-risk, due soon, or fine. */
  status: "ok" | "due" | "late";
  note: string | null;
  /** Appliances and fridges standing in the room. */
  objects: { id: string; tall: boolean; status: "ok" | "due" | "late" }[];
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

function Room({ room, z }: { room: ViewRoom; z: number }) {
  const { x, y, w, d } = room;
  const perRow = Math.max(1, Math.floor((w - 2) / 3));
  return (
    <Link href={`/areas/${room.id}`} className="group outline-none" style={{ outline: "none" }} aria-label={`${room.name}${room.note ? `, ${room.note}` : ""}`}>
      <polygon
        points={pts([iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)])}
        fill={FILL[room.status]} stroke="rgb(var(--wall-side))" strokeWidth={0.25}
        className="transition-[filter] group-hover:brightness-95 group-active:brightness-90 group-focus-visible:stroke-[0.9] group-focus-visible:[stroke:rgb(var(--accent))]"
      />
      <polygon points={pts([iso(x, y, z), iso(x + w, y, z), iso(x + w, y, z + WALL), iso(x, y, z + WALL)])} fill="rgb(var(--wall))" stroke="rgb(var(--floor))" strokeWidth={0.2} fillOpacity={0.72} />
      <polygon points={pts([iso(x, y, z), iso(x, y + d, z), iso(x, y + d, z + WALL), iso(x, y, z + WALL)])} fill="rgb(var(--wall-side))" stroke="rgb(var(--floor))" strokeWidth={0.2} fillOpacity={0.72} />
      {room.objects.slice(0, perRow * Math.max(1, Math.floor((d - 2) / 6))).map((o, i) => (
        <Cuboid key={o.id} x={x + 1 + (i % perRow) * 3} y={y + 0.6 + Math.floor(i / perRow) * 3} z={z} w={2.2} d={2.2} h={o.tall ? 5 : 2.8} fill={OBJECT[o.status]} />
      ))}
    </Link>
  );
}

/** Drawn after every wall on the floor, so a room in front never hides a name. */
function RoomLabel({ room, z, font }: { room: ViewRoom; z: number; font: number }) {
  const { x, y, w, d } = room;
  const words = room.name.split(" ");
  const fits = (s: string) => s.length * font * 0.56 < (w + d) * 0.866 * 0.8;
  const lines = fits(room.name) ? [room.name] : words;
  const showLabel = lines.every(fits) && lines.length * font * 1.1 < (w + d) * 0.5 * 0.8;
  const [cx, cy] = iso(x + w / 2, y + d / 2, z);
  if (!showLabel) return null;
  return (
        <text x={cx} y={cy + font * (0.35 - (lines.length - 1) * 0.5) + (room.objects.length ? font * 0.6 : 0)} textAnchor="middle" fontSize={font} fontWeight={600} fill="rgb(var(--fg))"
          stroke={FILL[room.status]} strokeWidth={font * 0.25} strokeLinejoin="round" paintOrder="stroke" pointerEvents="none" aria-hidden>
          {lines.map((l, i) => <tspan key={i} x={cx} dy={i ? font : 0}>{l}</tspan>)}
        </text>
  );
}

export function HouseView({ rooms, hasAttic }: { rooms: ViewRoom[]; hasAttic: boolean }) {
  const floors = useMemo(() => [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b), [rooms]);
  const [floor, setFloor] = useState<number | "all">(floors.length > 1 ? "all" : floors[0]!);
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
  return (
    <div>
      <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="w-full max-h-[62dvh] select-none" role="group" aria-label="Your house. Choose a room to open it.">
        {layers.map((l) => (
          <g key={l.floor}>
            {l.rooms.map((r) => <Room key={r.id} room={r} z={l.z} />)}
            {l.rooms.map((r) => <RoomLabel key={r.id} room={r} z={l.z} font={box.w / (floor === "all" ? 32 : 28)} />)}
          </g>
        ))}
      </svg>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex flex-1 gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Floor">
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
    </div>
  );
}
