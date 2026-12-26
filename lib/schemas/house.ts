import { z } from "zod";
import { ASSET_KINDS } from "@/lib/home/catalog";
import { RoomLayout } from "@/lib/house/space";
import { Geometry } from "@/lib/schemas/home";

export const MAX_PLANS = 4;
/** More than this in one reading gets slow. People can add more afterwards. */
export const MAX_ROOM_PHOTOS = 40;

const id = z.string().uuid();
const name = z.string().trim().min(1).max(40);
const color = z.string().regex(/^#[0-9a-f]{6}$/).nullable();
const unit = z.number().min(0).max(1);

export const ReadHouseRequest = z.object({
  plan_ids: z.array(id).max(MAX_PLANS).default([]),
  photo_ids: z.array(id).max(MAX_ROOM_PHOTOS).default([]),
  /** Frames of one video, in order. */
  film: z.boolean().default(false),
  rooms: z.array(Geometry.extend({ name })).max(80).default([]),
  only: name.nullable().default(null),
}).refine((r) => r.plan_ids.length + r.photo_ids.length > 0, "add a picture");

export const BuildRequest = z.object({
  rooms: z.array(z.object({
    area_id: id.nullable(), name, icon: z.string().max(40), kind: z.enum(["room", "outdoor"]), geometry: Geometry, size_estimated: z.boolean(),
    floor_color: color, wall_color: color, floor_material: z.string().max(40).nullable(), layout: RoomLayout.nullable().default(null),
    photo_ids: z.array(id).max(MAX_ROOM_PHOTOS),
    appliances: z.array(z.object({ kind: z.enum(ASSET_KINDS), name: z.string().trim().min(1).max(80), brand: z.string().max(80).nullable(), photo_id: id, x: unit, y: unit })).max(40),
  })).min(1).max(80),
});
export type BuildRequest = z.infer<typeof BuildRequest>;
