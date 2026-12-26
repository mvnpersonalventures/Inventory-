/**
 * Turns a reading into a house. Claude says what it sees and where; everything
 * after that is ordinary geometry here, so it is free to redo as the person
 * corrects things and never leaves rooms overlapping.
 */
import { bounds, type Placed } from "@/lib/home/layout";
import { TYPE_ICON, type HouseFindings } from "@/lib/house/reading";
import { listedAs, type ListingFindings } from "@/lib/house/listing";
import { area, clash, heightOf, OUTSIDE, spans, walls, type Opening, type Pt, type RoomLayout, type Shaped, type Thing, type Wall } from "@/lib/house/space";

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
  /** What the listing sheet calls it, if it is on one. */
  listing?: string | null;
  /** Position from a plan or the saved model. Null: we choose one. */
  at: { x: number; y: number } | null;
  estimated: boolean;
  floor_color: string | null;
  wall_color: string | null;
  floor_material: string | null;
  photo_ids: string[];
  /** Shape, doors, windows and furniture, once photos or a plan have shown them. */
  layout: RoomLayout | null;
};
type Spot = Placed & { floor: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function uniqueName(name: string, taken: string[]): string {
  if (!taken.some((t) => same(t, name))) return name;
  const base = name.replace(/ \d+$/, "").slice(0, 36);
  for (let n = 2; ; n++) if (!taken.some((t) => same(t, `${base} ${n}`))) return `${base} ${n}`;
}

// ------------------------------------------------------------ tidying a reading

export type Scale = "known" | "printed" | "listing" | "sqft" | "guess";
export type KnownWidth = { room: number; feet: number };
type Found = HouseFindings["rooms"][number];
const half = (v: number) => Math.round(v * 2) / 2;
const tenth = (v: number) => Math.round(v * 10) / 10;

/** Walls drawn a few inches apart become one shared wall. A measured edge is kept as measured. */
function snapTo(values: number[], measured: [number, number][] = []): (v: number) => number {
  const groups: number[][] = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    const g = groups.at(-1);
    if (g && v - g[0]! <= 0.9) g.push(v);
    else groups.push([v]);
  }
  const at = groups.map((g) => ({ g, to: measured.find(([edge]) => g.includes(edge))?.[1] ?? half(g.reduce((a, b) => a + b, 0) / g.length) }));
  return (v) => at.find(({ g }) => v >= g[0]! - 0.4 && v <= g.at(-1)! + 0.4)?.to ?? half(v);
}

/** Drops repeated corners and corners in the middle of a straight wall. */
function clean(o: Pt[]): Pt[] {
  let out = o.filter((p, i) => { const q = o[(i + 1) % o.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.1; });
  for (let n = -1; n !== out.length;) {
    n = out.length;
    out = out.filter((p, i) => {
      const a = out[(i + out.length - 1) % out.length]!, b = out[(i + 1) % out.length]!;
      return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 0.05;
    });
  }
  return out;
}
const square = (o: Pt[]) => o.every((p, i) => { const q = o[(i + 1) % o.length]!; return p[0] === q[0] || p[1] === q[1]; });
const box = (o: Pt[]): Placed => {
  const xs = o.map((p) => p[0]), ys = o.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, d: Math.max(...ys) - y };
};
/** An outline already on the plan, in the form `clash` takes. */
const shaped = (o: Pt[]): Shaped => {
  const b = box(o);
  return { ...b, layout: { w: b.w, d: b.d, height: 8, lower_wall: null, openings: [], things: [], outline: o.map(([x, y]) => [x - b.x, y - b.y]) } };
};

/** What is left of a right-angled room once `small` is cut out of it, or null if nothing useful is. */
function cut(big: Pt[], small: Pt[]): Pt[] | null {
  const xs = [...new Set([...big, ...small].map((p) => p[0]))].sort((a, b) => a - b);
  const ys = [...new Set([...big, ...small].map((p) => p[1]))].sort((a, b) => a - b);
  const inside = (o: Pt[], i: number, j: number) => spans(o, (xs[i]! + xs[i + 1]!) / 2).some(([a, b]) => { const y = (ys[j]! + ys[j + 1]!) / 2; return y > a && y < b; });
  const free = new Set<string>();
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) if (inside(big, i, j) && !inside(small, i, j)) free.add(`${i},${j}`);
  let best: string[] = [], most = 0;
  const seen = new Set<string>();
  for (const start of free) {
    if (seen.has(start)) continue;
    const part = [start];
    seen.add(start);
    for (const c of part) {
      const [i, j] = c.split(",").map(Number) as Pt;
      for (const n of [`${i + 1},${j}`, `${i - 1},${j}`, `${i},${j + 1}`, `${i},${j - 1}`]) if (free.has(n) && !seen.has(n)) { seen.add(n); part.push(n); }
    }
    const size = part.reduce((s, c) => { const [i, j] = c.split(",").map(Number) as Pt; return s + (xs[i + 1]! - xs[i]!) * (ys[j + 1]! - ys[j]!); }, 0);
    if (size > most) { most = size; best = part; }
  }
  if (most < 9) return null;
  // Walk the edge with the room on the right.
  const cells = new Set(best), next = new Map<string, string[]>();
  const edge = (a: string, b: string) => next.set(a, [...(next.get(a) ?? []), b]);
  for (const c of best) {
    const [i, j] = c.split(",").map(Number) as Pt;
    if (!cells.has(`${i},${j - 1}`)) edge(`${i},${j}`, `${i + 1},${j}`);
    if (!cells.has(`${i + 1},${j}`)) edge(`${i + 1},${j}`, `${i + 1},${j + 1}`);
    if (!cells.has(`${i},${j + 1}`)) edge(`${i + 1},${j + 1}`, `${i},${j + 1}`);
    if (!cells.has(`${i - 1},${j}`)) edge(`${i},${j + 1}`, `${i},${j}`);
  }
  if ([...next.values()].some((v) => v.length > 1)) return null; // pinched to a point
  const first = [...next.keys()].sort((a, b) => { const [ai, aj] = a.split(",").map(Number) as Pt, [bi, bj] = b.split(",").map(Number) as Pt; return ai - bi || aj - bj; })[0]!;
  const loop: Pt[] = [];
  for (let k = first; loop.length <= next.size;) {
    const [i, j] = k.split(",").map(Number) as Pt;
    loop.push([xs[i]!, ys[j]!]);
    k = next.get(k)![0]!;
    if (k === first) break;
  }
  return loop.length === next.size ? clean(loop) : null; // a hole would leave edges over
}

/** Puts an opening flat on the nearest wall. */
function onWall(o: Opening, ws: Wall[]): Opening | null {
  const mx = (o.x1 + o.x2) / 2, my = (o.y1 + o.y2) / 2, size = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
  const best = ws.map((w) => {
    const ux = (w.b[0] - w.a[0]) / w.length, uy = (w.b[1] - w.a[1]) / w.length;
    const t = clamp((mx - w.a[0]) * ux + (my - w.a[1]) * uy, 0, w.length);
    const skew = size ? Math.abs((o.x2 - o.x1) * uy - (o.y2 - o.y1) * ux) / size : 0;
    return { w, ux, uy, t, cost: Math.hypot(mx - w.a[0] - ux * t, my - w.a[1] - uy * t) + skew * 1.5 };
  }).sort((a, b) => a.cost - b.cost)[0];
  if (!best || best.cost > 2) return null;
  const { w, ux, uy } = best, long = clamp(size, 1, w.length), t = clamp(best.t, long / 2, w.length - long / 2);
  const p = (v: number): Pt => [tenth(w.a[0] + ux * v), tenth(w.a[1] + uy * v)];
  const [x1, y1] = p(t - long / 2), [x2, y2] = p(t + long / 2);
  return long >= 1 ? { kind: o.kind, x1, y1, x2, y2 } : null;
}

function inside(f: Found, o: Pt[], at: Placed, sx: (v: number) => number, sy: (v: number) => number): RoomLayout {
  const local = o.map(([x, y]): Pt => [x - at.x, y - at.y]);
  const ws = walls(local);
  return {
    w: at.w, d: at.d, height: half(clamp(f.ceiling_ft || 8, 6, 20)), lower_wall: f.lower_wall_color,
    outline: local.length === 4 && square(local) ? null : local,
    openings: f.openings.slice(0, 30).flatMap((v) => onWall({ kind: v.kind, x1: v.x1 - at.x, y1: v.y1 - at.y, x2: v.x2 - at.x, y2: v.y2 - at.y }, ws) ?? []),
    things: f.things.map((t): Thing => {
      const outside = OUTSIDE.has(t.kind);
      const [ax, bx] = [Math.min(t.x1, t.x2), Math.max(t.x1, t.x2)].map((v) => (outside ? sx(v) : v) - at.x) as Pt;
      const [ay, by] = [Math.min(t.y1, t.y2), Math.max(t.y1, t.y2)].map((v) => (outside ? sy(v) : v) - at.y) as Pt;
      const w = tenth(clamp(bx - ax, 0.1, outside ? 40 : at.w)), d = tenth(clamp(by - ay, 0.1, outside ? 40 : at.d));
      return {
        kind: t.kind, name: t.name, faces: t.faces, color: t.color, w, d,
        x: tenth(outside ? clamp(ax, -40, at.w + 20) : clamp(ax, 0, at.w - w)), y: tenth(outside ? clamp(ay, -40, at.d + 20) : clamp(ay, 0, at.d - d)),
        h: tenth(clamp(t.height_ft > 0 ? t.height_ft : heightOf(t.kind), 0.1, 20)), z: tenth(clamp(t.base_ft, 0, 12)),
      };
    }),
  };
}

/**
 * Puts a reading together with the rooms we already know. Every room it drew
 * keeps its place; sizes use the best evidence there is: a width the person
 * measured, sizes printed on a plan, a listing sheet, the home's total area, or
 * the estimate.
 */
export function assemble(known: DraftRoom[], found: HouseFindings, opts: { sqft?: number | null; measured?: KnownWidth | null; listing?: ListingFindings | null } = {}): { rooms: DraftRoom[]; scale: Scale } {
  const usable = found.rooms.map((f, i) => ({ f, i, o: clean(f.outline.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).map((p): Pt => [p.x, p.y])) }));
  const drawn = usable.filter(({ o }) => o.length >= 3 && area(o) > 4);
  const measured = opts.measured && drawn.find(({ i }) => i === opts.measured!.room);
  const indoor = drawn.filter(({ f }) => !["garage", "attic", "outdoor"].includes(f.type) && f.level >= 0).reduce((s, { o }) => s + area(o), 0);
  // A listing rounds each room, so the typical difference sets the scale and no single room can.
  const listed = known.length ? [] : drawn.flatMap(({ f, o }) => { const l = listedAs(opts.listing, f), b = box(o); return l?.w && l.d ? [Math.sqrt((l.w * l.d) / (b.w * b.d))] : []; }).sort((a, b) => a - b);
  const typical = listed.length ? (listed[Math.floor((listed.length - 1) / 2)]! + listed[Math.ceil((listed.length - 1) / 2)]!) / 2 : 0;
  const [scale, k]: [Scale, number] = measured ? ["known", opts.measured!.feet / box(measured.o).w]
    : found.sized ? ["printed", 1] : typical ? ["listing", clamp(typical, 0.5, 2)] : opts.sqft && indoor && !known.length ? ["sqft", Math.sqrt(opts.sqft / indoor)] : ["guess", 1];
  const size = (f: Found): Found => k === 1 ? f : {
    ...f, openings: f.openings.map((v) => ({ ...v, x1: v.x1 * k, y1: v.y1 * k, x2: v.x2 * k, y2: v.y2 * k })),
    things: f.things.map((t) => ({ ...t, x1: t.x1 * k, y1: t.y1 * k, x2: t.x2 * k, y2: t.y2 * k })),
  };

  const rooms = known.map((r) => ({ ...r, photo_ids: [...r.photo_ids] }));
  const shapes = new Map<number, Pt[]>(), snaps = new Map<number, [(v: number) => number, (v: number) => number]>();
  for (const level of new Set(drawn.map(({ f }) => f.level))) {
    const here = drawn.filter(({ f }) => f.level === level).map((r) => ({ ...r, o: r.o.map(([x, y]): Pt => [x * k, y * k]) }));
    const m = measured && here.find(({ i }) => i === measured.i), mb = m && box(m.o);
    const sx = snapTo(here.flatMap(({ o }) => o.map((p) => p[0])), mb ? [[mb.x, half(mb.x)], [m!.o.reduce((a, p) => Math.max(a, p[0]), -Infinity), half(mb.x) + half(opts.measured!.feet)]] : []);
    const sy = snapTo(here.flatMap(({ o }) => o.map((p) => p[1])));
    snaps.set(level, [sx, sy]);
    const placed: { i: number; o: Pt[] }[] = [];
    // Small rooms first: where two overlap, the bigger one gives way.
    for (const r of here.map(({ i, o }) => ({ i, o: clean(o.map(([x, y]): Pt => [sx(x), sy(y)])) })).filter(({ o }) => o.length >= 3 && box(o).w >= 2 && box(o).d >= 2).sort((a, b) => area(a.o) - area(b.o))) {
      let o: Pt[] | null = r.o;
      for (const p of placed) if (o && clash(shaped(o), shaped(p.o))) o = square(o) && square(p.o) ? cut(o, p.o) : null;
      if (o && box(o).w >= 2 && box(o).d >= 2) { placed.push({ i: r.i, o }); shapes.set(r.i, o); }
    }
  }

  // Line the drawing up with what is already on the plan, or start it at the corner.
  const homes = found.rooms.map((f) => (f.existing ? rooms.find((r) => same(r.name, f.existing!)) : undefined));
  const mid = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const offsets = (axis: 0 | 1) => found.rooms.flatMap((_, i) => { const o = shapes.get(i), r = homes[i]; return o && r?.at ? [half((axis ? r.at.y : r.at.x) - (axis ? box(o).y : box(o).x))] : []; });
  const all = [...shapes.values()].flat();
  const alone = !known.some((r) => r.at);
  const dx = mid(offsets(0)) ?? (alone && all.length ? -Math.min(...all.map((p) => p[0])) : 0);
  const dy = mid(offsets(1)) ?? (alone && all.length ? -Math.min(...all.map((p) => p[1])) : 0);

  found.rooms.forEach((raw, i) => {
    const f = size(raw), o = shapes.get(i), at = o && box(o);
    const fit = o && at ? inside(f, o, at, ...snaps.get(f.level)!) : null;
    let room = homes[i];
    if (!room) {
      const spot = at && { x: at.x + dx, y: at.y + dy };
      room = {
        key: `found-${i}`, area_id: null, name: uniqueName(f.name, rooms.map((r) => r.name)), icon: TYPE_ICON[f.type], kind: f.type === "outdoor" ? "outdoor" : "room",
        floor: clamp(f.level, -2, 6), w: at ? clamp(at.w, 2, 200) : 12, d: at ? clamp(at.d, 2, 200) : 10, at: spot ?? null, estimated: scale !== "known" && scale !== "printed",
        floor_color: null, wall_color: null, floor_material: null, photo_ids: [], layout: null,
      };
      rooms.push(room);
    }
    // A room already on the plan keeps its size; what is in it stretches to fit.
    if (fit && (!room.layout || fit.things.length >= room.layout.things.length)) room.layout = fit;
    room.listing = listedAs(opts.listing, f)?.name ?? null;
    room.photo_ids.push(...f.photo_ids);
    room.floor_color = f.floor_color ?? room.floor_color;
    room.wall_color = f.wall_color ?? room.wall_color;
    room.floor_material = f.floor_material ?? room.floor_material;
  });
  // The plan starts at zero, so a room found to the left or above moves everything over.
  const left = Math.min(0, ...rooms.map((r) => r.at?.x ?? 0)), up = Math.min(0, ...rooms.map((r) => r.at?.y ?? 0));
  return { scale, rooms: rooms.map((r) => (r.at && (left || up) ? { ...r, at: { x: r.at.x - left, y: r.at.y - up } } : r)) };
}

/**
 * Gives every room a place. Rooms with a known position keep it. The rest go
 * against a wall of what is there, keeping each floor compact.
 */
export function layout<T extends DraftRoom>(rooms: T[]): (T & Spot)[] {
  const out: (T & Spot)[] = [];
  const loose: T[] = [];
  for (const r of rooms) {
    const spot = r.at && { ...r, x: r.at.x, y: r.at.y };
    if (spot && !out.some((o) => o.floor === spot.floor && clash(o, spot))) out.push(spot);
    else loose.push(r);
  }
  const pinned = new Set(out.map((r) => r.key));

  for (const floor of [...new Set(loose.map((r) => r.floor))]) {
    const left = loose.filter((r) => r.floor === floor);
    const here = out.filter((r) => r.floor === floor);
    const anchored = here.length > 0;
    while (left.length) {
      left.sort((a, b) => b.w * b.d - a.w * a.d);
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
        return W * D + Math.abs(W - D) * 8;
      };
      const best = spots.map((s) => ({ ...s, w: r.w, d: r.d }))
        .filter((s) => (!anchored || (s.x >= 0 && s.y >= 0)) && !here.some((h) => clash(h, { ...s, layout: r.layout })))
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
