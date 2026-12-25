/**
 * Turns readings into a house. Claude says what it sees; everything about
 * where rooms go is ordinary geometry here, so it is free to redo as the
 * person corrects things and never leaves rooms overlapping.
 */
import { bounds, overlaps, type Placed } from "@/lib/home/layout";
import { TYPE_ICON, type PhotoFindings, type PlanReading } from "@/lib/house/reading";

export type DraftRoom = {
  key: string;
  /** Set when this is a room already in the home. */
  area_id: string | null;
  name: string;
  icon: string;
  kind: "room" | "outdoor";
  floor: number;
  w: number;
  d: number;
  /** Position from a plan or the saved model. Null: we choose one. */
  at: { x: number; y: number } | null;
  estimated: boolean;
  floor_color: string | null;
  wall_color: string | null;
  floor_material: string | null;
  photo_ids: string[];
  connects: string[];
};
export type DraftAppliance = PhotoFindings["appliances"][number] & { key: string; keep: boolean };
type Spot = Placed & { floor: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function uniqueName(name: string, taken: string[]): string {
  if (!taken.some((t) => same(t, name))) return name;
  const base = name.replace(/ \d+$/, "").slice(0, 36);
  for (let n = 2; ; n++) if (!taken.some((t) => same(t, `${base} ${n}`))) return `${base} ${n}`;
}

// ---------------------------------------------------------------- floor plans

export type PlanScale = "known" | "printed" | "sqft" | "guess";
export type KnownWidth = { room: number; feet: number };
type RawRoom = PlanReading["rooms"][number];
const width = (r: RawRoom) => Math.abs(r.box.x2 - r.box.x1);
const depth = (r: RawRoom) => Math.abs(r.box.y2 - r.box.y1);
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;

/** Walls drawn a few inches apart become one shared edge. A measured edge is kept as measured. */
function snapEdges(values: number[], measured: [number, number][] = []): (v: number) => number {
  const groups: number[][] = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    const g = groups.at(-1);
    if (g && v - g[0]! <= 1.5) g.push(v);
    else groups.push([v]);
  }
  return (v) => {
    const g = groups.find((x) => v >= x[0]! && v <= x.at(-1)!)!;
    return measured.find(([edge]) => g.includes(edge))?.[1] ?? Math.round(g.reduce((a, b) => a + b, 0) / g.length);
  };
}

/** Cut overlaps out of the larger room, losing as little of it as possible. Returns rooms that can't fit. */
function separate<T extends Placed>(rooms: T[]): { fit: T[]; stuck: T[] } {
  const fit = rooms.map((r) => ({ ...r }));
  const stuck: T[] = [];
  for (;;) {
    let pair: [T, T] | null = null;
    for (let i = 0; i < fit.length && !pair; i++)
      for (let j = i + 1; j < fit.length; j++) if (overlaps(fit[i]!, fit[j]!)) { pair = [fit[i]!, fit[j]!]; break; }
    if (!pair) return { fit, stuck };
    const [big, small] = pair[0].w * pair[0].d >= pair[1].w * pair[1].d ? pair : [pair[1], pair[0]];
    const best = [
      { x: big.x, y: big.y, w: small.x - big.x, d: big.d },
      { x: small.x + small.w, y: big.y, w: big.x + big.w - small.x - small.w, d: big.d },
      { x: big.x, y: big.y, w: big.w, d: small.y - big.y },
      { x: big.x, y: small.y + small.d, w: big.w, d: big.y + big.d - small.y - small.d },
    ].filter((r) => r.w >= 3 && r.d >= 3).sort((a, b) => b.w * b.d - a.w * a.d)[0];
    if (best) Object.assign(big, best);
    else stuck.push(...fit.splice(fit.indexOf(small), 1));
  }
}

/**
 * Pixels to feet, best evidence first: a width the person measured, sizes
 * printed on the plan, the home's total area, or a typical room.
 */
export function planRooms(reading: PlanReading, opts: { sqft?: number | null; known?: KnownWidth | null }): { rooms: DraftRoom[]; scale: PlanScale } {
  const raw = reading.rooms.map((r, i) => ({ r, i })).filter(({ r }) => width(r) > 4 && depth(r) > 4).slice(0, 60);
  if (raw.length === 0) return { rooms: [], scale: "guess" };
  const plans = [...new Set(raw.map(({ r }) => r.plan))].sort((a, b) => a - b);
  const known = opts.known ? raw.find(({ i }) => i === opts.known!.room) : undefined;
  const knownScale = known ? opts.known!.feet / width(known.r) : null;

  const printed = new Map(plans.flatMap((p) => {
    // Comparing areas works even if width and depth were read the wrong way round.
    const s = raw.filter(({ r }) => r.plan === p && r.width_ft && r.depth_ft && r.width_ft > 2 && r.depth_ft > 2)
      .map(({ r }) => Math.sqrt((r.width_ft! * r.depth_ft!) / (width(r) * depth(r))));
    return s.length ? [[p, median(s)] as const] : [];
  }));
  const indoor = raw.filter(({ r }) => !["garage", "attic", "outdoor"].includes(r.type) && r.level >= 0);
  const area = indoor.reduce((sum, { r }) => sum + width(r) * depth(r), 0);
  const shared = knownScale ?? (opts.sqft && area ? Math.sqrt(opts.sqft / area) : Math.sqrt(130 / median(raw.map(({ r }) => width(r) * depth(r)))));
  const scaleOf = (p: number) => (known?.r.plan === p ? knownScale! : printed.get(p) ?? shared);
  const scale: PlanScale = knownScale ? "known" : printed.size === plans.length ? "printed" : opts.sqft && area ? "sqft" : "guess";

  const names: string[] = [];
  const rooms: DraftRoom[] = [];
  for (const level of [...new Set(raw.map(({ r }) => r.level))]) {
    let offset = 0; // two drawings of one floor go side by side
    for (const p of plans) {
      const here = raw.filter(({ r }) => r.level === level && r.plan === p);
      if (here.length === 0) continue;
      const s = scaleOf(p);
      const left = Math.min(...here.map(({ r }) => Math.min(r.box.x1, r.box.x2)));
      const top = Math.min(...here.map(({ r }) => Math.min(r.box.y1, r.box.y2)));
      const feet = here.map(({ r, i }) => ({
        r, i, x1: (Math.min(r.box.x1, r.box.x2) - left) * s, x2: (Math.max(r.box.x1, r.box.x2) - left) * s,
        y1: (Math.min(r.box.y1, r.box.y2) - top) * s, y2: (Math.max(r.box.y1, r.box.y2) - top) * s,
      }));
      const m = known && feet.find((f) => f.i === known.i);
      const sx = snapEdges(feet.flatMap((f) => [f.x1, f.x2]), m ? [[m.x1, Math.round(m.x1)], [m.x2, Math.round(m.x1) + Math.round(opts.known!.feet)]] : []);
      const sy = snapEdges(feet.flatMap((f) => [f.y1, f.y2]));
      const boxes = feet.map((f) => ({
        r: f.r, i: f.i, x: clamp(sx(f.x1), 0, 240) + offset, y: clamp(sy(f.y1), 0, 480),
        w: clamp(sx(f.x2) - sx(f.x1), 2, 200), d: clamp(sy(f.y2) - sy(f.y1), 2, 200),
      }));
      const { fit, stuck } = separate(boxes);
      for (const b of [...fit, ...stuck].sort((a, b) => a.i - b.i)) {
        const name = uniqueName(b.r.name.replace(/\s+/g, " ").trim().slice(0, 34).trim() || "Room", names);
        names.push(name);
        rooms.push({
          key: `plan-${b.i}`, area_id: null, name, icon: TYPE_ICON[b.r.type], kind: b.r.type === "outdoor" ? "outdoor" : "room",
          floor: clamp(b.r.level, -2, 6), w: b.w, d: b.d, at: fit.includes(b) ? { x: b.x, y: b.y } : null,
          estimated: scale === "guess" || scale === "sqft",
          floor_color: null, wall_color: null, floor_material: null, photo_ids: [], connects: [],
        });
      }
      offset += Math.max(0, ...fit.map((b) => b.x + b.w - offset));
    }
  }
  return { rooms, scale };
}

// --------------------------------------------------------------- room photos

/** Adds what the photos show to the rooms we already know, and new rooms for the rest. */
export function addPhotos(known: DraftRoom[], found: PhotoFindings): DraftRoom[] {
  const rooms = known.map((r) => ({ ...r, photo_ids: [...r.photo_ids], connects: [...r.connects] }));
  const keyOf = new Map<string, string>(); // the reader's room names to ours
  for (const [i, f] of found.rooms.entries()) {
    const label = f.name.toLowerCase();
    let room = f.existing ? rooms.find((r) => same(r.name, f.existing!)) : undefined;
    if (!room) {
      room = {
        key: `photo-${f.photo_ids[0] ?? i}`, area_id: null, name: uniqueName(f.name, rooms.map((r) => r.name)), icon: TYPE_ICON[f.type],
        kind: f.type === "outdoor" ? "outdoor" : "room", floor: clamp(f.level ?? 0, -2, 6),
        w: clamp(Math.round(f.width_ft) || 12, 3, 80), d: clamp(Math.round(f.depth_ft) || 10, 3, 80), at: null, estimated: true,
        floor_color: null, wall_color: null, floor_material: null, photo_ids: [], connects: [],
      };
      rooms.push(room);
    }
    keyOf.set(label, room.key);
    keyOf.set(room.name.toLowerCase(), room.key);
    room.photo_ids.push(...f.photo_ids);
    room.floor_color = f.floor_color ?? room.floor_color;
    room.wall_color = f.wall_color ?? room.wall_color;
    room.floor_material = f.floor_material ?? room.floor_material;
  }
  for (const f of found.rooms) {
    const room = rooms.find((r) => r.key === keyOf.get(f.name.toLowerCase()));
    if (room) room.connects = [...new Set([...room.connects, ...f.connects_to.flatMap((n) => keyOf.get(n.toLowerCase()) ?? [])])].filter((k) => k !== room.key);
  }
  return rooms;
}

/** Shared wall long enough for a door. */
function touches(a: Placed, b: Placed): boolean {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
  return (x === 0 && y >= 3) || (y === 0 && x >= 3);
}

/**
 * Gives every room a place. Rooms with a known position keep it. The rest go
 * against a wall of what is there, next to rooms they open onto when we know,
 * keeping each floor compact.
 */
export function layout<T extends DraftRoom>(rooms: T[]): (T & Spot)[] {
  const out: (T & Spot)[] = [];
  const loose: T[] = [];
  for (const r of rooms) {
    const spot = r.at && { ...r, x: r.at.x, y: r.at.y };
    if (spot && !out.some((o) => o.floor === spot.floor && overlaps(o, spot))) out.push(spot);
    else loose.push(r);
  }
  const pinned = new Set(out.map((r) => r.key));
  const linked = (a: T, b: T) => a.connects.includes(b.key) || b.connects.includes(a.key);

  for (const floor of [...new Set(loose.map((r) => r.floor))]) {
    const left = loose.filter((r) => r.floor === floor);
    const here = out.filter((r) => r.floor === floor);
    const anchored = here.length > 0;
    while (left.length) {
      const ties = (r: T) => here.filter((h) => linked(r, h)).length;
      left.sort((a, b) => ties(b) - ties(a) || b.w * b.d - a.w * a.d);
      const r = left.shift()!;
      const spots = here.length === 0 ? [{ x: 0, y: 0 }] : here.flatMap((h) => [
        { x: h.x + h.w, y: h.y }, { x: h.x + h.w, y: h.y + h.d - r.d },
        { x: h.x, y: h.y + h.d }, { x: h.x + h.w - r.w, y: h.y + h.d },
        { x: h.x - r.w, y: h.y }, { x: h.x - r.w, y: h.y + h.d - r.d },
        { x: h.x, y: h.y - r.d }, { x: h.x + h.w - r.w, y: h.y - r.d },
      ]);
      const cost = (s: Placed) => {
        const all = [...here, s];
        const W = Math.max(...all.map((a) => a.x + a.w)) - Math.min(...all.map((a) => a.x));
        const D = Math.max(...all.map((a) => a.y + a.d)) - Math.min(...all.map((a) => a.y));
        return W * D + Math.abs(W - D) * 8 - 2000 * here.filter((h) => linked(r, h) && touches(s, h)).length;
      };
      const best = spots.map((s) => ({ ...s, w: r.w, d: r.d }))
        .filter((s) => (!anchored || (s.x >= 0 && s.y >= 0)) && !here.some((h) => overlaps(h, s)))
        .sort((a, b) => cost(a) - cost(b))[0] ?? { x: bounds(here).w, y: 0 };
      here.push({ ...r, x: best.x, y: best.y });
    }
    // Nothing fixed on this floor, so slide it to the corner.
    const dx = anchored ? 0 : Math.min(...here.map((r) => r.x));
    const dy = anchored ? 0 : Math.min(...here.map((r) => r.y));
    out.push(...here.filter((r) => !pinned.has(r.key)).map((r) => ({ ...r, x: r.x - dx, y: r.y - dy })));
  }
  const order = new Map(rooms.map((r, i) => [r.key, i]));
  return out.sort((a, b) => order.get(a.key)! - order.get(b.key)!);
}
