import { z } from "zod";

export const ScanRequest = z.object({
  area_id: z.string().uuid(),
  photo_paths: z.array(z.string().min(1).max(512)).min(1).max(12),
});
export type ScanRequest = z.infer<typeof ScanRequest>;

export const AcceptDetectionsRequest = z.object({
  scan_id: z.string().uuid(),
  /** "count": photos show everything there, so set quantities. "add": new groceries, so add to them. */
  mode: z.enum(["count", "add"]).default("count"),
  decisions: z
    .array(
      z.object({
        detection_id: z.string().uuid(),
        accepted: z.boolean(),
        // Optional client overrides; if missing, the original detection values are used.
        name: z.string().min(1).max(120).optional(),
        brand: z.string().max(80).nullable().optional(),
        quantity: z.number().min(0).max(999).optional(),
        unit: z.string().max(20).optional(),
        expiration_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        category: z.string().max(40).nullable().optional(),
      }),
    )
    .min(1)
    .max(200),
});
export type AcceptDetectionsRequest = z.infer<typeof AcceptDetectionsRequest>;

export const ItemMutation = z.object({
  area_id: z.string().uuid().optional(),
  name: z.string().min(1).max(120).optional(),
  brand: z.string().max(80).nullable().optional(),
  quantity: z.number().min(0).max(999).optional(),
  unit: z.string().max(20).optional(),
  expiration_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  purchased_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  low_stock_threshold: z.number().min(0).max(9999).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
});
export type ItemMutation = z.infer<typeof ItemMutation>;

export const NewItemRequest = ItemMutation.extend({
  area_id: z.string().uuid(),
  name: z.string().min(1).max(120),
});
export type NewItemRequest = z.infer<typeof NewItemRequest>;

export const ShoppingListItemMutation = z.object({
  name: z.string().min(1).max(120),
  quantity: z.number().min(0).max(999).default(1),
  unit: z.string().max(20).default("count"),
  /** The upkeep this is for, so the bought part is known to be its spare. */
  task_id: z.string().uuid().nullable().optional(),
});
export type ShoppingListItemMutation = z.infer<typeof ShoppingListItemMutation>;
