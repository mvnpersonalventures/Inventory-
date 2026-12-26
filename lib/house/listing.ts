import { z } from "zod";
import { ASSET_KINDS, type AssetKindKey } from "@/lib/home/catalog";
import { ROOM_TYPES, TYPE_ICON, type RoomType } from "@/lib/house/reading";
import type { DraftRoom } from "@/lib/house/draft";

/**
 * A real estate listing sheet: room sizes, equipment and ages from one file.
 * There is deliberately no field for names, phone numbers, prices or the
 * address, so none of those can be kept.
 */
export const ListingReading = z.object({
  rooms: z.array(z.object({
    name: z.string().describe("Plain name, such as Living Room, Primary Bedroom, Bedroom 2"),
    type: z.enum(ROOM_TYPES),
    level: z.number().int().describe("0 is the main (first) floor, 1 the second floor, 2 the third, -1 the basement"),
    side_1_ft: z.number().nullable().describe("First number printed, in feet. Null if no size is given."),
    side_2_ft: z.number().nullable().describe("Second number printed, in feet"),
  })),
  systems: z.array(z.object({
    kind: z.enum(ASSET_KINDS),
    name: z.string().describe("Short, such as Gas range"),
    brand: z.string().nullable(),
    room: z.string().nullable().describe("Exact name of the room above it is in, if the sheet says or it can only be there. Else null."),
    year: z.number().int().nullable().describe("Year it was installed, replaced or last done"),
    year_from: z.enum(["stated", "renovation", "none"]).describe("stated: the sheet dates this item itself. renovation: only the room's renovation is dated. none: no year"),
  })),
  year_built: z.number().int().nullable(),
  square_feet: z.number().int().nullable().describe("Living area, not the lot"),
});
export type ListingReading = z.infer<typeof ListingReading>;

export type ListedRoom = { name: string; type: RoomType; level: number; w: number | null; d: number | null };
export type ListedSystem = { kind: AssetKindKey; name: string; brand: string | null; room: string | null; year: number | null; guessed: boolean };
export type ListingFindings = { rooms: ListedRoom[]; systems: ListedSystem[]; year_built: number | null; square_feet: number | null };

const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n).trim();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function checkListing(r: ListingReading, thisYear: number): ListingFindings {
  const names = new Set<string>();
  const rooms = r.rooms.slice(0, 40).flatMap((room): ListedRoom[] => {
    const name = clip(room.name, 34);
    if (!name || names.has(name.toLowerCase())) return [];
    names.add(name.toLowerCase());
    const [w, d] = [room.side_1_ft, room.side_2_ft].map((v) => (v !== null && v >= 2 && v <= 200 ? Math.round(v * 2) / 2 : null));
    return [{ name, type: room.type, level: Math.min(6, Math.max(-2, room.level)), w: w && d ? w : null, d: w && d ? d : null }];
  });
  const systems = r.systems.slice(0, 60).flatMap((s): ListedSystem[] => {
    const year = s.year_from !== "none" && s.year && s.year >= 1850 && s.year <= thisYear ? s.year : null;
    // Every house has windows. Only their age is news.
    if (s.kind === "other" || (s.kind === "windows" && !year)) return [];
    return [{ kind: s.kind, name: clip(s.name, 80) || "Equipment", brand: s.brand ? clip(s.brand, 80) || null : null,
      room: rooms.find((x) => s.room && same(x.name, s.room))?.name ?? null, year, guessed: year !== null && s.year_from === "renovation" }];
  });
  return {
    rooms, systems,
    year_built: r.year_built && r.year_built >= 1600 && r.year_built <= thisYear ? r.year_built : null,
    square_feet: r.square_feet && r.square_feet >= 200 && r.square_feet <= 20_000 ? r.square_feet : null,
  };
}

/** The listed room a drawn one is. A shared name only counts on the same floor: "Primary Bedroom" can be on either. */
export function listedAs(listing: ListingFindings | null | undefined, r: { listing?: string | null; name: string; level: number }): ListedRoom | undefined {
  return listing?.rooms.find((l) => (r.listing ? same(l.name, r.listing) : same(l.name, r.name) && l.level === r.level));
}

/** Listings round sizes and don't say which side is which, so only a clear difference counts. */
export function disagrees(room: { w: number; d: number }, l: ListedRoom | undefined): boolean {
  if (!l?.w || !l.d) return false;
  const [a, b] = [room.w, room.d].sort((x, y) => x - y), [p, q] = [l.w, l.d].sort((x, y) => x - y);
  return Math.abs(a! - p!) >= 1.5 || Math.abs(b! - q!) >= 1.5;
}

/** Rooms on the sheet that the pictures didn't show. It gives sizes, not how rooms connect, so they have no position. */
export function unseen(listing: ListingFindings | null | undefined, rooms: DraftRoom[]): DraftRoom[] {
  const all = listing?.rooms ?? [];
  const isRoom = (l: ListedRoom, r: DraftRoom) => (r.listing ? same(r.listing, l.name) : same(r.name, l.name) && r.floor === l.level);
  const missing = all.filter((l) => !rooms.some((r) => isRoom(l, r)));
  const unnamed = rooms.filter((r) => !all.some((l) => isRoom(l, r)));
  // The only bathroom drawn on a floor is the only one listed there, whatever each is called.
  const alike = (l: ListedRoom) => l.type !== "other" && unnamed.filter((r) => r.floor === l.level && r.icon === TYPE_ICON[l.type]).length === 1
    && missing.filter((m) => m.level === l.level && m.type === l.type).length === 1;
  return missing.filter((l) => !alike(l)).map((l) => ({
    key: `listing-${all.indexOf(l)}`, area_id: null, name: l.name, listing: l.name, icon: TYPE_ICON[l.type], kind: l.type === "outdoor" ? "outdoor" : "room", floor: l.level,
    w: l.w ?? 12, d: l.d ?? 10, at: null, estimated: true, floor_color: null, wall_color: null, floor_material: null, photo_ids: [], layout: null,
  }));
}

/**
 * Pairs what the sheet lists with what the pictures already found, so nothing
 * is added twice. `dated` maps a found appliance to its entry on the sheet.
 */
export function pairSystems(systems: ListedSystem[], found: { kind: string; room: string | null }[]): { dated: Map<number, number>; extra: number[] } {
  const dated = new Map<number, number>(), left = new Set(systems.keys());
  for (const exact of [true, false]) for (const i of [...left]) {
    const s = systems[i]!;
    const n = found.findIndex((f, k) => !dated.has(k) && f.kind === s.kind && (!exact || (s.room !== null && f.room !== null && same(f.room, s.room))));
    if (n >= 0) { dated.set(n, i); left.delete(i); }
  }
  return { dated, extra: [...left] };
}

/** We only know the year, so assume the middle of it. This year's can't be in the future. */
export const installedOn = (year: number | null, today: string): string | null => (year === null ? null : [`${year}-07-01`, today].sort()[0]!);
