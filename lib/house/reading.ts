import { z } from "zod";
import { ASSET_KINDS, type AssetKindKey } from "@/lib/home/catalog";

/** What Claude reports from photos and plans. Nothing here is saved until someone has reviewed it. */

export const ROOM_TYPES = ["living", "kitchen", "dining", "bedroom", "bathroom", "garage", "utility", "closet", "attic", "outdoor", "other"] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
export const TYPE_ICON: Record<RoomType, string> = {
  living: "sofa", kitchen: "utensils-crossed", dining: "utensils-crossed", bedroom: "bed", bathroom: "bath",
  garage: "car", utility: "wrench", closet: "archive", attic: "home", outdoor: "tree", other: "box",
};

const Box = z.object({ x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number() }).describe("Absolute pixels in that image, origin at the top left");
const level = z.number().int().describe("0 is the main (entry) floor, 1 the floor above, -1 the basement");

export const PlanReading = z.object({
  rooms: z.array(z.object({
    name: z.string().describe("As printed on the plan, in title case, or a plain name such as Hallway"),
    type: z.enum(ROOM_TYPES),
    plan: z.number().int().describe("Which plan image, counting from 1"),
    level,
    box: Box,
    width_ft: z.number().nullable().describe("Printed size only, converted to feet. Null if not printed."),
    depth_ft: z.number().nullable(),
  })),
});
export type PlanReading = z.infer<typeof PlanReading>;

const FLOORS = ["hardwood", "laminate", "tile", "carpet", "vinyl", "concrete", "stone", "other"] as const;
export const PhotoReading = z.object({
  rooms: z.array(z.object({
    name: z.string(),
    existing: z.string().nullable().describe("The exact name from the list of known rooms if this is one of them, else null"),
    type: z.enum(ROOM_TYPES),
    level: level.nullable(),
    photos: z.array(z.number().int()).describe("Photo numbers showing this room, best overview first"),
    width_ft: z.number().describe("Your best estimate of the whole room"),
    depth_ft: z.number(),
    floor_color: z.string().nullable().describe("Main floor colour as #rrggbb"),
    wall_color: z.string().nullable().describe("Main wall colour as #rrggbb"),
    floor_material: z.enum(FLOORS).nullable(),
    connects_to: z.array(z.string()).describe("Names of rooms visible through a doorway or opening"),
  })),
  appliances: z.array(z.object({
    kind: z.enum(ASSET_KINDS),
    name: z.string().describe("Short, such as French door fridge"),
    brand: z.string().nullable().describe("Only if you can read it"),
    photo: z.number().int(),
    box: Box,
  })),
  unusable: z.array(z.number().int()).describe("Photos that don't show part of a home or are too dark or blurry to use"),
});
export type PhotoReading = z.infer<typeof PhotoReading>;

/** The reading after checks, using our photo ids and positions as fractions. */
export type PhotoFindings = {
  rooms: (Omit<PhotoReading["rooms"][number], "photos"> & { photo_ids: string[] })[];
  appliances: { kind: AssetKindKey; name: string; brand: string | null; photo_id: string; x: number; y: number }[];
  /** Photos no room claimed. */
  loose: string[];
};

const hex = (c: string | null) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);
const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n).trim();

export function checkPhotos(r: PhotoReading, photos: { id: string; width: number; height: number }[]): PhotoFindings {
  const claimed = new Set<number>();
  const rooms = r.rooms.map(({ photos: numbers, ...room }) => ({
    ...room,
    name: clip(room.name, 34) || "Room",
    floor_color: hex(room.floor_color), wall_color: hex(room.wall_color),
    // One photo, one room: the first to claim it wins.
    photo_ids: numbers.filter((n) => photos[n - 1] && !claimed.has(n) && claimed.add(n)).map((n) => photos[n - 1]!.id),
  })).filter((room) => room.photo_ids.length > 0);
  const appliances = r.appliances.flatMap((a) => {
    const p = photos[a.photo - 1];
    // Too vague to pin or forecast one by one.
    if (!p || !claimed.has(a.photo) || a.kind === "windows" || a.kind === "other") return [];
    const at = (v: number, size: number) => Math.min(0.97, Math.max(0.03, v / size));
    return [{ kind: a.kind, name: clip(a.name, 80) || "Appliance", brand: a.brand ? clip(a.brand, 80) || null : null, photo_id: p.id,
      x: at((a.box.x1 + a.box.x2) / 2, p.width), y: at((a.box.y1 + a.box.y2) / 2, p.height) }];
  });
  return { rooms, appliances, loose: photos.filter((_, i) => !claimed.has(i + 1)).map((p) => p.id) };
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
