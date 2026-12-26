import { describe, expect, it } from "vitest";
import { assemble, layout, uniqueName, type DraftRoom } from "@/lib/house/draft";
import { checkListing, disagrees, installedOn, pairSystems, unseen, type ListingFindings, type ListingReading } from "@/lib/house/listing";
import { fitsReader, jpegSize, readerSize } from "@/lib/house/image-size";
import { checkHouse, type HouseReading } from "@/lib/house/reading";
import { area, clash, corners, feet, holes, onPlan, openings, RoomLayout, things, walls, type Pt } from "@/lib/house/space";

type Raw = HouseReading["rooms"][number];
const at = (p: Pt[]) => p.map(([x, y]) => ({ x, y }));
const rect = (x1: number, y1: number, x2: number, y2: number) => at([[x1, y1], [x2, y1], [x2, y2], [x1, y2]]);
const raw = (name: string, outline: Raw["outline"], o: Partial<Raw> = {}): Raw =>
  ({ name, existing: null, listing: null, type: "bedroom", level: 0, photos: [], outline, ceiling_ft: 8, floor_material: null, floor_color: null, wall_color: null, lower_wall_color: null, openings: [], things: [], ...o });
const pics = [1, 2, 3, 4].map((n) => ({ id: `p${n}`, width: 1000, height: 500, plan: false }));
const found = (rooms: Raw[], o: Partial<HouseReading> = {}, photos = pics, film = false) => checkHouse({ rooms, appliances: [], sizes_from: "estimated", people: [], unusable: [], ...o }, photos, film);
const clear = (rooms: (Parameters<typeof clash>[0] & { floor: number })[]) => rooms.every((a, i) => rooms.every((b, j) => i >= j || a.floor !== b.floor || !clash(a, b)));
const room = (key: string, w: number, d: number, o: Partial<DraftRoom> = {}): DraftRoom => ({
  key, area_id: null, name: key, icon: "box", kind: "room", floor: 0, w, d, at: null, estimated: true,
  floor_color: null, wall_color: null, floor_material: null, photo_ids: [], layout: null, ...o,
});
const thing = (kind: Raw["things"][number]["kind"], x1: number, y1: number, x2: number, y2: number): Raw["things"][number] =>
  ({ kind, name: kind, x1, y1, x2, y2, height_ft: 3, base_ft: 0, faces: "down", color: "#ABCDEF" });

describe("a drawing of the house", () => {
  const plan = [raw("Living", rect(10, 10, 30.2, 25)), raw("Kitchen", rect(30.5, 10.2, 42, 25.1)), raw("Bedroom", rect(10.1, 25.4, 25, 37)), raw("Bath", rect(25.2, 25.3, 42.1, 37))];

  it("closes gaps between walls and starts at the corner", () => {
    const { rooms, scale } = assemble([], found(plan, { sizes_from: "printed" }));
    expect(scale).toBe("printed");
    expect(rooms[0]).toMatchObject({ name: "Living", at: { x: 0, y: 0 }, w: 20.5, d: 15, estimated: false });
    expect(rooms[1]!.at!.x).toBe(20.5);
    expect(rooms[2]!.at!.y).toBe(15);
    expect(clear(layout(rooms))).toBe(true);
  });

  it("scales from square feet, and a measured room beats everything", () => {
    const sqft = assemble([], found(plan), { sqft: 3456 });
    expect(sqft.scale).toBe("sqft");
    expect(Math.abs(sqft.rooms.reduce((s, r) => s + r.w * r.d, 0) - 3456)).toBeLessThan(80);
    const known = assemble([], found(plan), { sqft: 3456, measured: { room: 1, feet: 23 } });
    expect(known).toMatchObject({ scale: "known" });
    expect(known.rooms[1]).toMatchObject({ w: 23, estimated: false });
    expect(clear(layout(known.rooms))).toBe(true);
  });

  it("keeps an angled wall, and rooms on both sides of it", () => {
    const { rooms } = assemble([], found([
      raw("Hall", at([[14, 8], [20, 8], [20, 20], [18, 20], [18, 17], [14, 13]]), { type: "other" }),
      raw("Study", at([[0, 13], [14, 13], [18, 17], [18, 24], [0, 24]]), { openings: [{ kind: "door", x1: 15, y1: 13.8, x2: 16.8, y2: 15.6 }] }),
    ]));
    const placed = layout(rooms);
    expect(placed[0]).toMatchObject({ x: 14, y: 0, w: 6, d: 12 });
    expect(placed[1]).toMatchObject({ x: 0, y: 5, w: 18, d: 11 });
    expect(clash(placed[0]!, placed[1]!)).toBe(false);
    // The door sits on the angled wall itself.
    const slant = walls(corners(placed[1]!)).find((w) => w.a[0] !== w.b[0] && w.a[1] !== w.b[1])!;
    expect(holes(slant, openings(placed[1]!))).toHaveLength(1);
  });

  it("gives an overlap to the smaller room and keeps the bigger one L-shaped", () => {
    const { rooms } = assemble([], found([raw("Bedroom", rect(0, 0, 14, 12)), raw("Closet", rect(10, 8, 14, 12), { type: "closet" })]));
    const placed = layout(rooms);
    expect(corners(placed[0]!)).toHaveLength(6);
    expect(area(onPlan(placed[0]!))).toBe(14 * 12 - 16);
    expect(clear(placed)).toBe(true);
  });

  it("survives nonsense", () => {
    const { rooms } = assemble([], found([raw("Line", at([[0, 0], [9, 0]])), raw("Speck", rect(0, 0, 1, 1)), raw("Wild", rect(NaN, 0, 5, 5)), raw("Same", rect(0, 0, 10, 10)), raw("Same", rect(0, 0, 10, 10))]));
    expect(rooms.map((r) => r.name)).toEqual(["Line", "Speck", "Wild", "Same", "Same 2"]);
    expect(clear(layout(rooms))).toBe(true);
  });

  it("keeps furniture inside the walls and closets outside them, in a form the database takes", () => {
    const { rooms } = assemble([], found([raw("Den", rect(5, 5, 17, 15), { lower_wall_color: "#AABBCC", things: [thing("sofa", 15, 6, 19, 9), thing("closet", 17.2, 5.1, 20, 9)], openings: [{ kind: "window", x1: 8, y1: 5.6, x2: 11, y2: 5.6 }, { kind: "door", x1: 60, y1: 60, x2: 63, y2: 60 }] })]));
    const l = rooms[0]!.layout!;
    expect(RoomLayout.safeParse(l).success).toBe(true);
    expect(l.things[0]).toMatchObject({ x: 8, y: 1, w: 4, color: "#abcdef" });
    expect(l.things[1]).toMatchObject({ x: 12, y: 0, w: 3 });
    expect(l.openings).toEqual([{ kind: "window", x1: 3, y1: 0, x2: 6, y2: 0 }]);
    // Resizing the room carries its contents along without stretching them.
    expect(things({ ...rooms[0]!, x: 0, y: 0, w: 24 })[0]).toMatchObject({ x: 18, w: 4 });
  });
});

describe("photos", () => {
  const box = { x1: 400, y1: 100, x2: 600, y2: 300 };
  it("checks everything the reader says, and never keeps a picture of a person", () => {
    const f = found([raw("Living Room", rect(0, 0, 9, 9), { photos: [1, 9, 2, 4], floor_color: "#AA8866", wall_color: "beige" }), raw("Copy", rect(9, 0, 18, 9), { photos: [2] })], {
      appliances: [{ kind: "refrigerator", name: "Fridge", brand: null, room: "living room", photo: 1, box }, { kind: "furnace", name: "Ghost", brand: null, room: "Living Room", photo: 7, box }, { kind: "windows", name: "Window", brand: null, room: "Living Room", photo: 1, box }],
      people: [4], unusable: [3],
    });
    expect(f.rooms[0]).toMatchObject({ photo_ids: ["p1", "p2"], floor_color: "#aa8866", wall_color: null });
    expect(f.rooms[1]!.photo_ids).toEqual([]);
    expect(f.appliances).toEqual([{ kind: "refrigerator", name: "Fridge", brand: null, room: 0, photo_id: "p1", x: 0.5, y: 0.4 }]);
    // A dark photo someone chose is offered back. A dark still from a video is not.
    expect(f).toMatchObject({ loose: ["p3"], people: 1 });
    expect(found([raw("Den", rect(0, 0, 9, 9), { photos: [1, 2, 4] })], { unusable: [3] }, pics, true).loose).toEqual([]);
  });

  it("matches rooms already on the plan and lines new ones up with them", () => {
    const base = [room("kitchen", 12, 14, { name: "Kitchen", at: { x: 0, y: 3 }, estimated: false })];
    const f = found([raw("Cooking area", rect(20, 0, 32, 14), { existing: "kitchen", photos: [1], floor_color: "#aa8866" }), raw("Den", rect(10, 0, 20, 14), { photos: [2] })]);
    const placed = layout(assemble(base, f).rooms);
    expect(placed[0]).toMatchObject({ name: "Kitchen", x: 10, y: 3, w: 12, d: 14, photo_ids: ["p1"], floor_color: "#aa8866", estimated: false });
    expect(placed[1]).toMatchObject({ name: "Den", x: 0, y: 3, estimated: true });
  });
});

it("writes sizes the way people say them", () => {
  expect([feet(12), feet(12.5), feet(0.99), feet(5.999)]).toEqual(["12′", "12′ 6″", "1′", "6′"]);
});

describe("arranging rooms without a plan", () => {
  it("never overlaps and stays compact", () => {
    const rooms = [
      room("living", 20, 15, {}), room("kitchen", 14, 12), room("hall", 4, 14, {}),
      room("bed1", 14, 13), room("bed2", 11, 11), room("bath", 8, 6), room("up", 12, 12, { floor: 1 }),
    ];
    const placed = layout(rooms);
    expect(placed.map((r) => r.key)).toEqual(rooms.map((r) => r.key));
    expect(clear(placed)).toBe(true);
    expect(Math.min(...placed.map((r) => r.x))).toBe(0);
    const main = placed.filter((r) => r.floor === 0);
    const W = Math.max(...main.map((r) => r.x + r.w)), D = Math.max(...main.map((r) => r.y + r.d));
    expect(W * D).toBeLessThan(main.reduce((s, r) => s + r.w * r.d, 0) * 1.8);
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

describe("a listing sheet", () => {
  const sheet = (o: Partial<ListingFindings> = {}): ListingFindings => ({ year_built: null, square_feet: null, systems: [], rooms: [
    { name: "Living Room", type: "living", level: 0, w: 12, d: 24 }, { name: "Bedroom 2", type: "bedroom", level: 1, w: 12, d: 12 }, { name: "Bedroom 3", type: "bedroom", level: 1, w: 11, d: 20 }, { name: "Primary Bedroom", type: "bedroom", level: 2, w: 20, d: 14 },
  ], ...o });
  const upstairs = [raw("Blue room", rect(0, 0, 10, 10), { level: 1, listing: "Bedroom 2" }), raw("Kids", rect(10, 0, 20, 10), { level: 1, listing: "bedroom 3" }), raw("Primary Bedroom", rect(0, 10, 20, 22), { level: 1 })];

  it("keeps only facts it can use", () => {
    const r = checkListing({ year_built: 3000, square_feet: 5, rooms: [
      { name: " Living  Room ", type: "living", level: 0, side_1_ft: 12.2, side_2_ft: 21 }, { name: "living room", type: "living", level: 0, side_1_ft: 1, side_2_ft: 1 }, { name: "Rec Room", type: "other", level: -1, side_1_ft: null, side_2_ft: 14 },
    ], systems: [
      { kind: "roof", name: "Roof", brand: null, room: "The moon", year: 2018, year_from: "stated" }, { kind: "range", name: "Range", brand: " ", room: "living room", year: 2020, year_from: "renovation" },
      { kind: "dryer", name: "Dryer", brand: null, room: null, year: 2050, year_from: "stated" }, { kind: "washer", name: "Washer", brand: null, room: null, year: 1925, year_from: "none" },
      { kind: "windows", name: "Windows", brand: null, room: null, year: null, year_from: "none" }, { kind: "other", name: "Shed", brand: null, room: null, year: null, year_from: "none" },
    ] } satisfies ListingReading, 2026);
    expect(r.rooms).toEqual([{ name: "Living Room", type: "living", level: 0, w: 12, d: 21 }, { name: "Rec Room", type: "other", level: -1, w: null, d: null }]);
    expect(r.systems.map((s) => [s.kind, s.year, s.guessed, s.room, s.brand])).toEqual([["roof", 2018, false, null, null], ["range", 2020, true, "Living Room", null], ["dryer", null, false, null, null], ["washer", null, false, null, null]]);
    expect(r).toMatchObject({ year_built: null, square_feet: null });
  });

  it("sizes the drawing by its typical room, whichever way round sizes are printed", () => {
    const { rooms, scale } = assemble([], found(upstairs), { listing: sheet() });
    expect(scale).toBe("listing");
    // Areas say 1.2 and 1.48 times bigger, so everything grows by the middle of the two.
    expect(rooms[0]).toMatchObject({ w: 13.5, listing: "Bedroom 2", estimated: true });
    expect(clear(layout(rooms))).toBe(true);
    // A tape measure, a printed plan and rooms already saved all beat a listing.
    expect(assemble([], found(upstairs), { listing: sheet(), measured: { room: 0, feet: 11 } }).scale).toBe("known");
    expect(assemble([], found(upstairs, { sizes_from: "printed" }), { listing: sheet() }).scale).toBe("printed");
    expect(assemble([room("Den", 10, 10, { at: { x: 0, y: 0 } })], found(upstairs), { listing: sheet() }).scale).toBe("guess");
    expect(assemble([], found(upstairs), { listing: sheet({ rooms: [] }) }).scale).toBe("guess");
  });

  it("says when a room clearly differs, and does not mix up two floors", () => {
    const { rooms } = assemble([], found(upstairs), { listing: sheet() });
    expect(disagrees({ w: 13, d: 12 }, sheet().rooms[1])).toBe(false);
    expect(disagrees({ w: 20, d: 11 }, sheet().rooms[2])).toBe(false);
    expect(disagrees({ w: 17, d: 11 }, sheet().rooms[2])).toBe(true);
    // The listing's primary bedroom is on the third floor. The one drawn on the second is not it.
    expect(rooms[2]!.listing).toBeNull();
    expect(unseen(sheet(), rooms).map((r) => [r.name, r.floor, r.at])).toEqual([["Living Room", 0, null], ["Primary Bedroom", 2, null]]);
  });

  it("does not offer the only bathroom on a floor twice", () => {
    const bath = (name: string, level = 1) => ({ name, type: "bathroom" as const, level, w: null, d: null });
    const drawn = [room("Bathroom", 6, 9, { floor: 1, icon: "bath" })];
    const names = (rooms: ListingFindings["rooms"]) => unseen(sheet({ rooms }), drawn).map((r) => r.name);
    expect(names([bath("Main Bath")])).toEqual([]);
    // With two listed there is no telling which one was filmed.
    expect(names([bath("Main Bath"), bath("Hall Bath"), bath("Basement Bath", -1)])).toEqual(["Main Bath", "Hall Bath", "Basement Bath"]);
  });

  it("dates what the pictures found and adds only the rest", () => {
    const s = (kind: ListingFindings["systems"][number]["kind"], where: string | null = null) => ({ kind, name: kind, brand: null, room: where, year: null, guessed: false });
    const { dated, extra } = pairSystems([s("refrigerator"), s("refrigerator", "Kitchen"), s("roof")], [{ kind: "refrigerator", room: "kitchen" }, { kind: "range", room: "Kitchen" }]);
    expect([...dated]).toEqual([[0, 1]]);
    expect(extra).toEqual([0, 2]);
    expect([installedOn(2018, "2026-12-26"), installedOn(2026, "2026-03-01"), installedOn(null, "2026-03-01")]).toEqual(["2018-07-01", "2026-03-01", null]);
  });
});
