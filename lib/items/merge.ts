import type { Database } from "@/lib/supabase/types";

type ItemRow = Database["public"]["Tables"]["items"]["Row"];

const STOPWORDS = new Set(["the", "a", "of", "with", "in", "and", "&", "by"]);

function norm(s: string | null | undefined): string {
  return (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOPWORDS.has(t))
    .sort()
    .join(" ");
}

/**
 * Decide whether a detection should merge into an existing item rather than
 * create a new row. Strategy:
 *   - Same area + same normalized (brand+name) tokens => merge.
 *   - Otherwise create new.
 *
 * Returns the candidate item's id, or null.
 */
export function findMergeTarget(
  detection: { name: string; brand?: string | null },
  existing: Pick<ItemRow, "id" | "name" | "brand" | "area_id">[],
  areaId: string,
): string | null {
  const key = norm(`${detection.brand ?? ""} ${detection.name}`);
  if (!key) return null;
  for (const it of existing) {
    if (it.area_id !== areaId) continue;
    const candidate = norm(`${it.brand ?? ""} ${it.name}`);
    if (candidate === key) return it.id;
  }
  return null;
}
