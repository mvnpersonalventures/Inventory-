import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .nullable();

export const Unit = z.enum([
  "count", "bottle", "can", "carton", "bag", "box", "jar",
  "loaf", "lb", "oz", "gal", "pack", "tube", "tray",
]);

export const CategoryGuess = z.enum([
  "produce", "dairy", "meat", "seafood", "frozen", "beverage",
  "condiment", "pantry", "snack", "bakery", "household",
  "tools", "automotive", "seasonal", "other",
]);

export const Detection = z.object({
  name: z.string().min(1).max(120),
  brand: z.string().max(80).nullable().optional(),
  quantity: z.number().min(0).max(999),
  unit: Unit,
  expiration_date: isoDate.optional(),
  category_guess: CategoryGuess.optional(),
  confidence: z.number().min(0).max(1),
  evidence: z.string().max(280).optional(),
});

export type Detection = z.infer<typeof Detection>;

export const RecordItemsInput = z.object({
  items: z.array(Detection).max(200),
});

export type RecordItemsInput = z.infer<typeof RecordItemsInput>;
