import { describe, expect, it } from "vitest";
import { overlaps, type Placed } from "@/lib/home/layout";
import { addPhotos, layout, planRooms, uniqueName, type DraftRoom } from "@/lib/house/draft";
import { fitsReader, jpegSize, readerSize } from "@/lib/house/image-size";
import { checkPhotos, type PhotoReading, type PlanReading } from "@/lib/house/reading";

type Raw = PlanReading["rooms"][number];
const raw = (name: string, x1: number, y1: number, x2: number, y2: number, o: Partial<Raw> = {}): Raw =>
  ({ name, type: "bedroom", plan: 1, level: 0, box: { x1, y1, x2, y2 }, width_ft: null, depth_ft: null, ...o });
const clear = (rooms: (Placed & { floor: number })[]) =>
  rooms.every((a, i) => rooms.every((b, j) => i >= j || a.floor !== b.floor || !overlaps(a, b)));
const room = (key: string, w: number, d: number, o: Partial<DraftRoom> = {}): DraftRoom => ({
  key, area_id: null, name: key, icon: "box", kind: "room", floor: 0, w, d, at: null, estimated: true,
  floor_color: null, wall_color: null, floor_material: null, photo_ids: [], connects: [], ...o,
});

describe("floor plans", () => {
  // Drawn at 20 px per foot, with 6-inch walls between rooms.
  const plan = [raw("Living", 100, 100, 500, 400), raw("Kitchen", 510, 100, 750, 400), raw("Bedroom", 100, 410, 400, 650), raw("Bath", 410, 410, 750, 650)];

  it("uses printed sizes for scale and closes the gaps left by walls", () => {
    const rooms = plan.map((r) => (r.name === "Living" ? { ...r, width_ft: 15, depth_ft: 20 } : r)); // read sideways
    const { rooms: out, scale } = planRooms({ rooms }, {});
    expect(scale).toBe("printed");
    expect(out[0]).toMatchObject({ name: "Living", at: { x: 0, y: 0 }, w: 20, d: 15, estimated: false });
    expect(out[1]!.at!.x).toBe(20);
    expect(out[2]!.at!.y).toBe(15);
    expect(clear(layout(out))).toBe(true);
  });

  it("scales from square feet, and a measured room beats everything", () => {
    const bySqft = planRooms({ rooms: plan }, { sqft: 900 });
    expect(bySqft.scale).toBe("sqft");
    const total = bySqft.rooms.reduce((s, r) => s + r.w * r.d, 0);
    expect(Math.abs(total - 900)).toBeLessThan(90);
    const known = planRooms({ rooms: plan }, { sqft: 900, known: { room: 0, feet: 40 } });
    expect(known.scale).toBe("known");
    expect(known.rooms[0]!.w).toBe(40);
    expect(planRooms({ rooms: plan }, { known: { room: 3, feet: 17 } }).rooms[3]!.w).toBe(17);
    expect(planRooms({ rooms: plan }, {}).scale).toBe("guess");
  });

  it("separates rooms whose boxes overlap, keeping the closet inside a bedroom", () => {
    const { rooms } = planRooms({ rooms: [raw("Bedroom", 0, 0, 400, 400, { width_ft: 20, depth_ft: 20 }), raw("Closet", 300, 0, 400, 120)] }, {});
    const placed = layout(rooms);
    expect(clear(placed)).toBe(true);
    expect(placed.find((r) => r.name === "Closet")).toMatchObject({ w: 5, d: 6 });
    expect(placed.find((r) => r.name === "Bedroom")!.w * placed.find((r) => r.name === "Bedroom")!.d).toBeGreaterThanOrEqual(280);
  });

  it("lines up floors, keeps names unique, and puts two drawings of a floor side by side", () => {
    const { rooms } = planRooms({ rooms: [
      raw("Bedroom", 100, 100, 300, 300), raw("Bedroom", 900, 500, 1100, 700, { level: 1 }), raw("Garage", 50, 50, 250, 250, { plan: 2 }),
    ] }, {});
    expect(rooms.map((r) => r.name).sort()).toEqual(["Bedroom", "Bedroom 2", "Garage"]);
    expect(rooms.find((r) => r.floor === 1)!.at).toEqual({ x: 0, y: 0 });
    expect(clear(layout(rooms))).toBe(true);
  });

  it("survives nonsense", () => {
    expect(planRooms({ rooms: [] }, {}).rooms).toEqual([]);
    const { rooms } = planRooms({ rooms: [raw("", 500, 400, 100, 100), raw("Same", 100, 100, 500, 400), raw("Line", 5, 5, 5, 900), raw("Far", 0, 0, 90000, 90000)] }, {});
    const placed = layout(rooms);
    expect(clear(placed)).toBe(true);
    for (const r of placed) expect(r.w >= 2 && r.w <= 200 && r.d >= 2 && r.d <= 200 && r.x >= 0 && r.x <= 500 && r.y >= 0 && r.y <= 500).toBe(true);
  });
});

describe("room photos", () => {
  const photos = [1, 2, 3, 4].map((n) => ({ id: `p${n}`, width: 1000, height: 500 }));
  const seen = (name: string, nums: number[], o: Partial<PhotoReading["rooms"][number]> = {}): PhotoReading["rooms"][number] =>
    ({ name, existing: null, type: "living", level: 0, photos: nums, width_ft: 15, depth_ft: 12, floor_color: "#AA8866", wall_color: "beige", floor_material: null, connects_to: [], ...o });
  const box = { x1: 400, y1: 100, x2: 600, y2: 300 };

  it("checks everything the reader says", () => {
    const f = checkPhotos({
      rooms: [seen("Living Room", [1, 9, 2]), seen("Copy", [2])],
      appliances: [{ kind: "refrigerator", name: "Fridge", brand: null, photo: 1, box }, { kind: "furnace", name: "Ghost", brand: null, photo: 7, box }, { kind: "windows", name: "Window", brand: null, photo: 1, box }],
      unusable: [3],
    }, photos);
    expect(f.rooms).toHaveLength(1);
    expect(f.rooms[0]).toMatchObject({ photo_ids: ["p1", "p2"], floor_color: "#aa8866", wall_color: null });
    expect(f.appliances).toEqual([{ kind: "refrigerator", name: "Fridge", brand: null, photo_id: "p1", x: 0.5, y: 0.4 }]);
    expect(f.loose).toEqual(["p3", "p4"]);
  });

  it("matches photos to rooms on the plan and adds the rest beside them", () => {
    const base = [room("kitchen", 12, 14, { name: "Kitchen", at: { x: 0, y: 0 }, estimated: false })];
    const f = checkPhotos({ rooms: [seen("Cooking area", [1], { existing: "kitchen" }), seen("Den", [2], { connects_to: ["Cooking area"] })], appliances: [], unusable: [] }, photos);
    const placed = layout(addPhotos(base, f));
    expect(placed[0]).toMatchObject({ name: "Kitchen", x: 0, y: 0, w: 12, photo_ids: ["p1"], floor_color: "#aa8866", estimated: false });
    expect(placed[1]).toMatchObject({ name: "Den", estimated: true, connects: ["kitchen"] });
    expect(clear(placed)).toBe(true);
  });
});

describe("arranging rooms without a plan", () => {
  it("never overlaps, stays compact, and puts connected rooms together", () => {
    const rooms = [
      room("living", 20, 15, { connects: ["kitchen", "hall"] }), room("kitchen", 14, 12), room("hall", 4, 14, { connects: ["bed1", "bed2", "bath"] }),
      room("bed1", 14, 13), room("bed2", 11, 11), room("bath", 8, 6), room("up", 12, 12, { floor: 1 }),
    ];
    const placed = layout(rooms);
    expect(placed.map((r) => r.key)).toEqual(rooms.map((r) => r.key));
    expect(clear(placed)).toBe(true);
    expect(Math.min(...placed.map((r) => r.x))).toBe(0);
    const main = placed.filter((r) => r.floor === 0);
    const W = Math.max(...main.map((r) => r.x + r.w)), D = Math.max(...main.map((r) => r.y + r.d));
    expect(W * D).toBeLessThan(main.reduce((s, r) => s + r.w * r.d, 0) * 1.8);
    const [l, k] = [placed[0]!, placed[1]!];
    expect(l.x + l.w === k.x || k.x + k.w === l.x || l.y + l.d === k.y || k.y + k.d === l.y).toBe(true);
  });

  it("leaves rooms already in the house exactly where they are", () => {
    const placed = layout([room("a", 10, 10, { at: { x: 5, y: 5 } }), ...["b", "c", "d", "e", "f"].map((k) => room(k, 9, 9))]);
    expect(placed[0]).toMatchObject({ x: 5, y: 5 });
    expect(clear(placed) && placed.every((r) => r.x >= 0 && r.y >= 0)).toBe(true);
  });
});

it("numbers repeated names", () => {
  expect(uniqueName("Bath", ["bath", "Bath 2"])).toBe("Bath 3");
  expect(uniqueName("Bedroom 2", ["Bedroom 2"])).toBe("Bedroom 3");
});

describe("image size", () => {
  it("matches the documented resize limits", () => {
    expect(fitsReader(1568, 1176)).toBe(true);
    expect(fitsReader(2576, 1932)).toBe(false);
    for (const [w, h] of [[4032, 3024], [3024, 4032], [9000, 900], [1200, 800]] as const) {
      const s = readerSize(w, h);
      expect(fitsReader(s.w, s.h)).toBe(true);
      expect(Math.abs(s.w / s.h - w / h) / (w / h)).toBeLessThan(0.01);
    }
  });
  it("reads a JPEG's real size and refuses anything else", () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 0x02, 0x58, 0x03, 0x20, 3, 0, 0, 0]);
    expect(jpegSize(jpeg)).toEqual({ w: 800, h: 600 });
    expect(jpegSize(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(jpegSize(jpeg.slice(0, 9))).toBeNull();
  });
});
