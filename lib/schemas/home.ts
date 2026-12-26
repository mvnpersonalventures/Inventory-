import { z } from "zod";
import { ASSET_KINDS } from "@/lib/home/catalog";
import { RoomLayout } from "@/lib/house/space";

const date = z.string().date();
const text = (max: number) => z.string().trim().min(1).max(max);
const id = z.string().uuid();

/** Every field optional and without its default, so a PATCH only touches what was sent. */
function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([k, v]) => [k, z.optional(v instanceof z.ZodDefault ? v.removeDefault() : v)]),
  );
  return z.object(shape as { [K in keyof S]: z.ZodOptional<S[K] extends z.ZodDefault<infer T> ? T : S[K]> });
}

const money = z.number().min(0).max(10_000_000);

export const HouseSpec = z.object({
  year_built: z.number().int().min(1600).max(2200).nullable(),
  square_feet: z.number().int().min(200).max(20_000),
  floors: z.number().int().min(1).max(3),
  bedrooms: z.number().int().min(0).max(10),
  bathrooms: z.number().int().min(1).max(8),
  garage: z.boolean(),
  basement: z.boolean(),
  attic: z.boolean(),
});

export const Geometry = z.object({
  floor: z.number().int().min(-2).max(6),
  // Half-foot steps.
  x: z.number().multipleOf(0.5).min(0).max(500),
  y: z.number().multipleOf(0.5).min(0).max(500),
  w: z.number().multipleOf(0.5).min(2).max(200),
  d: z.number().multipleOf(0.5).min(2).max(200),
});

export const AreaCreate = z.object({
  name: text(40),
  icon: z.string().max(40).default("box"),
  kind: z.enum(["room", "outdoor", "storage"]).default("room"),
  parent_id: id.nullable().default(null),
  geometry: Geometry.nullable().default(null),
});
export const AreaUpdate = z.object({
  name: text(40).optional(),
  icon: z.string().max(40).optional(),
  parent_id: id.nullable().optional(),
  geometry: Geometry.nullable().optional(),
  size_estimated: z.boolean().optional(),
  floor_color: z.string().regex(/^#[0-9a-f]{6}$/).optional(),
  wall_color: z.string().regex(/^#[0-9a-f]{6}$/).optional(),
  layout: RoomLayout.optional(),
});

export const AssetCreate = z.object({
  kind: z.enum(ASSET_KINDS),
  name: text(80),
  area_id: id.nullable(),
  brand: text(80).nullable().default(null),
  model: text(80).nullable().default(null),
  serial: text(80).nullable().default(null),
  installed_on: date.nullable().default(null),
  condition: z.enum(["good", "fair", "poor"]).default("good"),
  life_years: z.number().min(1).max(150).nullable().default(null),
  replacement_cost: money.nullable().default(null),
  warranty_until: date.nullable().default(null),
  notes: text(2000).nullable().default(null),
});
export const AssetUpdate = patchOf(AssetCreate.omit({ kind: true }).extend({ retired: z.boolean() }));

export const AssetReplace = AssetCreate.pick({ brand: true, model: true }).extend({ installed_on: date });

export const TaskCreate = z.object({
  title: text(120),
  asset_id: id.nullable().default(null),
  area_id: id.nullable().default(null),
  interval_days: z.number().int().min(1).max(7300),
  next_due_on: date,
  est_minutes: z.number().int().min(1).max(10_000).nullable().default(null),
  est_cost: money.nullable().default(null),
  supplies: text(200).nullable().default(null),
});
export const TaskUpdate = patchOf(TaskCreate);
export const TaskComplete = z.object({ done_on: date, cost: money.nullable().default(null) });

export const NoteBody = z.object({
  title: text(80),
  body: text(2000).nullable().default(null),
  phone: z.string().trim().regex(/^[0-9+()\-. x#*,]{3,40}$/i, "use digits").nullable().default(null),
  urgent: z.boolean().default(false),
});

export const ProjectCreate = z.object({
  title: text(120),
  kind: z.enum(["todo", "repair", "remodel"]).default("todo"),
  status: z.enum(["idea", "planned", "in_progress", "done"]).default("planned"),
  priority: z.number().int().min(1).max(3).default(2),
  area_id: id.nullable().default(null),
  asset_id: id.nullable().default(null),
  est_minutes: z.number().int().min(1).max(100_000).nullable().default(null),
  est_cost: money.nullable().default(null),
  due_on: date.nullable().default(null),
  notes: text(2000).nullable().default(null),
});
export const ProjectUpdate = patchOf(ProjectCreate);

export const AskRequest = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1)
    .max(20)
    .refine((m) => m[0]?.role === "user" && m.at(-1)?.role === "user", "must start and end with a question"),
});

/** Services browsers actually use. The server POSTs here, so no other host. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/];
export const PushSubscriptionBody = z.object({
  endpoint: z.string().url().max(1000).refine((u) => {
    const url = new URL(u);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
  }, "unknown push service"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});
