import { z } from "zod";
import { ASSET_KINDS, type AssetKindKey } from "@/lib/home/catalog";
import { FACES, THING_KINDS } from "@/lib/house/space";

/** What Claude reports from photos and plans. Nothing here is saved until someone has reviewed it. */

export const ROOM_TYPES = ["living", "kitchen", "dining", "bedroom", "bathroom", "garage", "utility", "closet", "attic", "outdoor", "other"] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
export const TYPE_ICON: Record<RoomType, string> = {
  living: "sofa", kitchen: "utensils-crossed", dining: "utensils-crossed", bedroom: "bed", bathroom: "bath",
  garage: "car", utility: "wrench", closet: "archive", attic: "home", outdoor: "tree", other: "box",
};

const Box = z.object({ x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number() }).describe("Absolute pixels in that image, origin at the top left");
const level = z.number().int().describe("0 is the main (entry) floor, 1 the floor above, -1 the basement");

const FLOORS = ["hardwood", "laminate", "tile", "carpet", "vinyl", "concrete", "stone", "other"] as const;
const ft = (what: string) => z.number().describe(what);
const hexColor = (what: string) => z.string().nullable().describe(`${what} as #rrggbb`);

/** One drawing of the whole house. Every position is in feet on the same page. */
export const HouseReading = z.object({
  rooms: z.array(z.object({
    name: z.string(),
    existing: z.string().nullable().describe("The exact name from the list of known rooms if this is one of them, else null"),
    listing: z.string().nullable().describe("The exact name from the listing sheet's rooms if this is one of them, else null"),
    type: z.enum(ROOM_TYPES),
    level,
    photos: z.array(z.number().int()).describe("Picture numbers mostly showing this room, best overview first. Leave out pictures with a person in them."),
    outline: z.array(z.object({ x: z.number(), y: z.number() })).describe("Corners in order, in feet, along the middle of the walls"),
    ceiling_ft: ft("Ceiling height, usually 8"),
    floor_material: z.enum(FLOORS).nullable(),
    floor_color: hexColor("Main floor colour"),
    wall_color: hexColor("Main wall colour"),
    lower_wall_color: hexColor("Wainscot or tile colour if the lower wall differs, else null."),
    openings: z.array(z.object({
      kind: z.enum(["door", "window", "opening"]), x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number(),
    })).describe("Both ends of each door, window or doorless opening, on the outline. List a door between two rooms in both."),
    things: z.array(z.object({
      kind: z.enum(THING_KINDS), name: z.string().describe("Short, such as Green dresser"),
      x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number(),
      height_ft: ft("Top to bottom of the object itself"), base_ft: ft("How far its bottom is above the floor, 0 if standing on it"),
      faces: z.enum(FACES).describe("Which way on the page its front points. For beds, the foot end. For stairs, the way you walk. For closets, towards the room."),
      color: hexColor("Its main colour"),
    })),
  })),
  appliances: z.array(z.object({
    kind: z.enum(ASSET_KINDS),
    name: z.string().describe("Short, such as French door fridge"),
    brand: z.string().nullable().describe("Only if you can read it"),
    room: z.string().describe("Name of the room it is in"),
    photo: z.number().int(),
    box: Box,
  })),
  sizes_from: z.enum(["printed", "estimated"]).describe("printed only if a plan with measurements set the scale"),
  people: z.array(z.number().int()).describe("Pictures showing any part of a person, including a reflection or a screen"),
  unusable: z.array(z.number().int()).describe("Pictures too dark or blurry, or not of a home"),
});
export type HouseReading = z.infer<typeof HouseReading>;

/** The reading with our photo ids, checked. Geometry is tidied later, in `draft.ts`. */
export type HouseFindings = {
  rooms: (Omit<HouseReading["rooms"][number], "photos"> & { photo_ids: string[] })[];
  appliances: { kind: AssetKindKey; name: string; brand: string | null; room: number; photo_id: string; x: number; y: number }[];
  /** Photos no room claimed. */
  loose: string[];
  /** Left out because someone is in them. */
  people: number;
  sized: boolean;
};

const hex = (c: string | null) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);
const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n).trim();

/** `photos` in the order Claude saw them. Plans come first and never belong to a room. */
export function checkHouse(r: HouseReading, photos: { id: string; width: number; height: number; plan: boolean }[], film = false): HouseFindings {
  const people = new Set(r.people);
  const claimed = new Set<number>();
  const usable = (n: number) => photos[n - 1] && !photos[n - 1]!.plan && !people.has(n);
  const rooms = r.rooms.slice(0, 60).map(({ photos: numbers, ...room }) => ({
    ...room,
    name: clip(room.name, 34) || "Room", listing: room.listing ? clip(room.listing, 34) || null : null,
    floor_color: hex(room.floor_color), wall_color: hex(room.wall_color), lower_wall_color: hex(room.lower_wall_color),
    things: room.things.slice(0, 80).map((t) => ({ ...t, name: clip(t.name, 60) || "Object", color: hex(t.color) })),
    // One photo, one room: the first to claim it wins.
    photo_ids: numbers.filter((n) => usable(n) && !claimed.has(n) && claimed.add(n)).map((n) => photos[n - 1]!.id),
  }));
  const appliances = r.appliances.flatMap((a) => {
    const p = photos[a.photo - 1];
    const room = rooms.findIndex((x) => x.name.toLowerCase() === clip(a.room, 34).toLowerCase());
    // Too vague to pin or forecast one by one.
    if (!p || p.plan || room < 0 || ["windows", "radiators", "other"].includes(a.kind)) return [];
    const at = (v: number, size: number) => Math.min(0.97, Math.max(0.03, v / size));
    return [{ kind: a.kind, name: clip(a.name, 80) || "Appliance", brand: a.brand ? clip(a.brand, 80) || null : null, room, photo_id: p.id,
      x: at((a.box.x1 + a.box.x2) / 2, p.width), y: at((a.box.y1 + a.box.y2) / 2, p.height) }];
  });
  // A blurry still from a film is no loss. A photo someone chose should not vanish without a word.
  const skip = new Set(film ? r.unusable : []);
  return {
    rooms, appliances, people: [...people].filter((n) => photos[n - 1] && !photos[n - 1]!.plan).length, sized: r.sizes_from === "printed",
    loose: photos.filter((p, i) => !p.plan && !claimed.has(i + 1) && !people.has(i + 1) && !skip.has(i + 1)).map((p) => p.id),
  };
}

export const LabelReading = z.object({
  kind: z.enum(ASSET_KINDS).nullable(),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  serial: z.string().nullable(),
  made_year: z.number().int().nullable(),
  made_month: z.number().int().nullable(),
  date_from: z.enum(["printed", "serial", "none"]).describe("printed: a manufacture date is on the label. serial: worked out from this brand's serial number format. none: unknown"),
});
export type LabelReading = z.infer<typeof LabelReading>;
