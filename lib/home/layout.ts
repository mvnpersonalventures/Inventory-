/** Floor-plan geometry: generating a starting plan and drawing it in 3D. */

export type Placed = { x: number; y: number; w: number; d: number };
export type HouseSpec = {
  square_feet: number;
  floors: number;
  bedrooms: number;
  bathrooms: number;
  garage: boolean;
  basement: boolean;
  attic: boolean;
};
export type PlannedRoom = Placed & { name: string; icon: string; floor: number };

type Want = { name: string; icon: string; weight: number };

/** Split a total into integer shares that add up exactly. */
function shares(total: number, weights: number[], min: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  let used = 0;
  let seen = 0;
  return weights.map((w, i) => {
    seen += w;
    const remaining = weights.length - 1 - i;
    const end = remaining === 0 ? total : Math.min(total - remaining * min, Math.round((seen / sum) * total));
    const size = Math.max(min, end - used);
    used += size;
    return size;
  });
}

/** Tile a floor with rooms: rows of similar total weight, no gaps or overlaps. */
function tile(rooms: Want[], width: number, depth: number, floor: number): PlannedRoom[] {
  const rowCount = Math.min(rooms.length, rooms.length <= 2 ? 1 : rooms.length <= 6 ? 2 : 3);
  const rows: Want[][] = Array.from({ length: rowCount }, () => []);
  const load = rows.map(() => 0);
  for (const room of [...rooms].sort((a, b) => b.weight - a.weight)) {
    const i = load.indexOf(Math.min(...load));
    rows[i]!.push(room);
    load[i]! += room.weight;
  }
  const depths = shares(depth, load, 6);
  let y = 0;
  return rows.flatMap((row, i) => {
    const widths = shares(width, row.map((r) => r.weight), 5);
    let x = 0;
    const out = row.map((r, j) => {
      const placed = { name: r.name, icon: r.icon, floor, x, y, w: widths[j]!, d: depths[i]! };
      x += widths[j]!;
      return placed;
    });
    y += depths[i]!;
    return out;
  });
}

export function generateHouse(spec: HouseSpec): PlannedRoom[] {
  const perFloor = Math.max(350, spec.square_feet / spec.floors);
  const width = Math.round(Math.sqrt(perFloor * 1.35));
  const depth = Math.round(perFloor / width);

  const beds: Want[] = Array.from({ length: spec.bedrooms }, (_, i) =>
    i === 0
      ? { name: "Primary Bedroom", icon: "bed", weight: 2.4 }
      : { name: `Bedroom ${i + 1}`, icon: "bed", weight: 1.6 },
  );
  const baths: Want[] = Array.from({ length: spec.bathrooms }, (_, i) => ({
    name: i === 0 ? "Bathroom" : `Bathroom ${i + 1}`, icon: "bath", weight: 0.8,
  }));

  const levels: Want[][] = Array.from({ length: spec.floors }, () => []);
  levels[0]!.push(
    { name: "Living Room", icon: "sofa", weight: 3 },
    { name: "Kitchen", icon: "utensils-crossed", weight: 2.2 },
    { name: "Dining Room", icon: "utensils-crossed", weight: 1.5 },
    { name: "Utility Closet", icon: "wrench", weight: 0.7 },
  );
  if (spec.floors === 1) levels[0]!.push(...beds, ...baths);
  else {
    const upper = levels.slice(1);
    // Keep one bathroom downstairs when there is one to spare.
    if (baths.length > 1) levels[0]!.push(baths.pop()!);
    beds.forEach((b, i) => upper[i % upper.length]!.push(b));
    baths.forEach((b, i) => upper[i % upper.length]!.push(b));
    upper.forEach((level, i) => {
      if (level.length === 0) level.push({ name: upper.length > 1 ? `Loft ${i + 1}` : "Loft", icon: "sofa", weight: 1 });
    });
  }

  const rooms = levels.flatMap((level, floor) => tile(level, width, depth, floor));
  if (spec.garage) rooms.push({ name: "Garage", icon: "car", floor: 0, x: width, y: Math.max(0, depth - 22), w: 20, d: Math.min(22, depth) });
  if (spec.basement) rooms.push({ name: "Basement", icon: "box", floor: -1, x: 0, y: 0, w: width, d: depth });
  if (spec.attic) rooms.push({ name: "Attic", icon: "home", floor: spec.floors, x: 0, y: 0, w: width, d: depth });
  return rooms;
}

export function overlaps(a: Placed, b: Placed): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
}

export function bounds(rooms: Placed[]): { w: number; d: number } {
  return {
    w: Math.max(1, ...rooms.map((r) => r.x + r.w)),
    d: Math.max(1, ...rooms.map((r) => r.y + r.d)),
  };
}

/** Quarter-turn a room clockwise inside a plan of the given size. */
export function rotate<T extends Placed>(room: T, size: { w: number; d: number }, turns: number): T {
  let r = room;
  let { w, d } = size;
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) {
    r = { ...r, x: d - r.y - r.d, y: r.x, w: r.d, d: r.w };
    [w, d] = [d, w];
  }
  return r;
}

/** Isometric projection, feet to drawing units. z points up. */
export function iso(x: number, y: number, z = 0): [number, number] {
  return [(x - y) * 0.866, (x + y) * 0.5 - z];
}

export function floorName(floor: number, topFloor: number, hasAttic: boolean): string {
  if (floor < 0) return floor === -1 ? "Basement" : `Basement ${-floor}`;
  if (hasAttic && floor === topFloor && floor > 0) return "Attic";
  return floor === 0 ? "Main floor" : `Floor ${floor + 1}`;
}
