/**
 * What is inside a room, in feet from its top-left corner on the plan:
 * its real outline, doors, windows, stairs and furniture.
 */
import { z } from "zod";
import type { Placed } from "@/lib/home/layout";

export const THING_KINDS = [
  "bed", "kids_bed", "crib", "sofa", "armchair", "chair", "stool", "ottoman", "table", "round_table", "desk", "dresser", "nightstand",
  "wardrobe", "shelves", "cabinet", "counter", "wall_cabinet", "island", "toilet", "sink", "vanity", "bathtub", "shower", "curtain",
  "radiator", "fireplace", "tv", "lamp", "wall_light", "rug", "mirror", "picture", "plant", "basket", "stairs_up", "stairs_down", "closet",
  "refrigerator", "range", "dishwasher", "microwave", "washer", "dryer", "water_heater", "furnace", "other",
] as const;
export type ThingKind = (typeof THING_KINDS)[number];
/** These belong to a room but sit outside its walls. */
export const OUTSIDE: ReadonlySet<ThingKind> = new Set(["stairs_up", "stairs_down", "closet"]);
/** Usual heights, for when a photo doesn't settle it. */
const HEIGHT: Partial<Record<ThingKind, number>> = {
  bed: 3.6, kids_bed: 2.5, crib: 3, sofa: 2.8, armchair: 3, chair: 3, stool: 1.5, ottoman: 1.4, table: 2.5, round_table: 2, desk: 2.5, dresser: 2.8,
  nightstand: 2, wardrobe: 7, shelves: 5, cabinet: 3, counter: 3, wall_cabinet: 2.5, island: 3, toilet: 2.4, sink: 2.8, vanity: 2.8, bathtub: 1.6,
  shower: 6.8, curtain: 6, radiator: 2.3, fireplace: 4, tv: 2.4, lamp: 4.5, wall_light: 1, rug: 0.06, mirror: 4, picture: 2, plant: 2.5, basket: 1.8,
  stairs_up: 8, stairs_down: 8, closet: 7, refrigerator: 5.8, range: 3, dishwasher: 2.8, microwave: 1.2, washer: 3.2, dryer: 3.2, water_heater: 5, furnace: 5,
};
export const heightOf = (kind: ThingKind) => HEIGHT[kind] ?? 2;

export const FACES = ["up", "down", "left", "right"] as const;
const n = (lo: number, hi: number) => z.number().min(lo).max(hi);
const hex = z.string().regex(/^#[0-9a-f]{6}$/);
const point = z.tuple([n(-5, 205), n(-5, 205)]);

export const Thing = z.object({
  kind: z.enum(THING_KINDS), name: z.string().min(1).max(60),
  /** Top-left corner and size on the plan. */
  x: n(-60, 260), y: n(-60, 260), w: n(0.05, 80), d: n(0.05, 80),
  /** Height, and how far off the floor it starts. */
  h: n(0.01, 30), z: n(0, 20), faces: z.enum(FACES), color: hex.nullable(),
});
export type Thing = z.infer<typeof Thing>;
export const Opening = z.object({ kind: z.enum(["door", "window", "opening"]), x1: n(-5, 205), y1: n(-5, 205), x2: n(-5, 205), y2: n(-5, 205) });
export type Opening = z.infer<typeof Opening>;

export const RoomLayout = z.object({
  /** The room size these positions belong to. If the room is resized later, positions stretch with it. */
  w: n(1, 200), d: n(1, 200), height: n(5, 30),
  /** Corners in order, angled walls allowed. Null for a plain rectangle. */
  outline: z.array(point).min(3).max(40).nullable(),
  lower_wall: hex.nullable(),
  openings: z.array(Opening).max(30),
  things: z.array(Thing).max(80),
});
export type RoomLayout = z.infer<typeof RoomLayout>;
export type Pt = [number, number];
export type Shaped = Placed & { layout?: RoomLayout | null };

/** Corners of a room in its own feet, stretched to the size it has now. */
export function corners(r: Shaped): Pt[] {
  const o = r.layout?.outline;
  if (!o) return [[0, 0], [r.w, 0], [r.w, r.d], [0, r.d]];
  const sx = r.w / r.layout!.w, sy = r.d / r.layout!.d;
  return o.map(([x, y]) => [x * sx, y * sy]);
}

const EPS = 0.05;
/** The stretches of floor crossed by a line down the plan at `x`. Works for angled walls too. */
export function spans(o: Pt[], x: number): Pt[] {
  const ys = o.flatMap(([ax, ay], i) => {
    const [bx, by] = o[(i + 1) % o.length]!;
    return (ax <= x && bx > x) || (bx <= x && ax > x) ? [ay + ((x - ax) / (bx - ax)) * (by - ay)] : [];
  }).sort((p, q) => p - q);
  return ys.flatMap((y, i): Pt[] => (i % 2 === 0 && ys[i + 1] !== undefined ? [[y, ys[i + 1]!]] : []));
}
export const onPlan = (r: Shaped): Pt[] => corners(r).map(([x, y]) => [x + r.x, y + r.y]);
export const area = (o: Pt[]) => Math.abs(o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** Like `overlaps`, but by real shape: an L-shaped room may wrap around its neighbour. */
export function clash(a: Shaped, b: Shaped): boolean {
  const x1 = Math.max(a.x, b.x), x2 = Math.min(a.x + a.w, b.x + b.w);
  if (x2 - x1 < EPS || Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y) < EPS) return false;
  if (!a.layout?.outline && !b.layout?.outline) return true;
  const pa = onPlan(a), pb = onPlan(b), n = Math.ceil((x2 - x1) * 4), step = (x2 - x1) / n;
  let shared = 0;
  for (let i = 0; i < n; i++) {
    const x = x1 + (i + 0.5) * step, sb = spans(pb, x);
    for (const [p, q] of spans(pa, x)) for (const [r, t] of sb) shared += Math.max(0, Math.min(q, t) - Math.max(p, r)) * step;
  }
  return shared > 0.5;
}

export type Wall = { a: Pt; b: Pt; /** Unit vector pointing into the room. */ inward: Pt; length: number };
export function walls(o: Pt[]): Wall[] {
  const turn = o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
  return o.flatMap((a, i) => {
    const b = o[(i + 1) % o.length]!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return length < EPS ? [] : [{ a, b, length, inward: [-turn * (b[1] - a[1]) / length, turn * (b[0] - a[0]) / length] as Pt }];
  });
}

/** Where along a wall each opening sits, in feet from the wall's start. */
export function holes(w: Wall, openings: Opening[]): { kind: Opening["kind"]; from: number; to: number }[] {
  const ux = (w.b[0] - w.a[0]) / w.length, uy = (w.b[1] - w.a[1]) / w.length;
  const along = (x: number, y: number) => (x - w.a[0]) * ux + (y - w.a[1]) * uy;
  const off = (x: number, y: number) => Math.abs((x - w.a[0]) * uy - (y - w.a[1]) * ux);
  return openings.flatMap((o) => {
    if (off(o.x1, o.y1) > 0.3 || off(o.x2, o.y2) > 0.3) return [];
    const s = along(o.x1, o.y1), t = along(o.x2, o.y2);
    const from = Math.max(0, Math.min(s, t)), to = Math.min(w.length, Math.max(s, t));
    return to - from > 0.6 ? [{ kind: o.kind, from, to }] : [];
  }).sort((a, b) => a.from - b.from).filter((h, i, all) => i === 0 || h.from >= all[i - 1]!.to - EPS);
}

/** 12.5 becomes 12′ 6″. */
export function feet(v: number): string {
  const inches = Math.round(v * 12);
  return `${Math.floor(inches / 12)}′${inches % 12 ? ` ${inches % 12}″` : ""}`;
}

/** Where things stand now: moved with the walls if the room was resized, but keeping their own size. */
export function things(r: Shaped): (Thing & { index: number })[] {
  const l = r.layout;
  if (!l) return [];
  const sx = r.w / l.w, sy = r.d / l.d;
  return l.things.map((t, index) => ({ ...t, index, x: (t.x + t.w / 2) * sx - t.w / 2, y: (t.y + t.d / 2) * sy - t.d / 2 }));
}
export function openings(r: Shaped): Opening[] {
  const l = r.layout;
  if (!l) return [];
  const sx = r.w / l.w, sy = r.d / l.d;
  return l.openings.map((o) => ({ kind: o.kind, x1: o.x1 * sx, x2: o.x2 * sx, y1: o.y1 * sy, y2: o.y2 * sy }));
}
