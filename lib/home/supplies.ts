import { addDays } from "@/lib/dates";

type Task = { id: string; title: string; asset_id: string | null; next_due_on: string; est_cost: number | null; supplies: string | null };
type Asset = { id: string; name: string; brand: string | null; model: string | null };

/** What to write on a shopping list so the right thing gets bought. */
export function supplyName(task: Pick<Task, "supplies">, asset?: Omit<Asset, "id">): string {
  const unit = asset && ([asset.brand, asset.model].filter(Boolean).join(" ") || asset.name);
  return (unit ? task.supplies!.replace(/for this model/i, `for ${unit}`) : task.supplies!).slice(0, 120);
}

/** Upkeep due soon that needs something bought. A job with no cost only needs tools. */
export function suppliesToBuy(tasks: Task[], assets: Asset[], parts: Record<string, unknown>, today: string) {
  const horizon = addDays(today, 30);
  return tasks
    .filter((t) => t.supplies && t.est_cost && t.next_due_on <= horizon && !parts[t.id])
    .map((t) => {
      const asset = assets.find((a) => a.id === t.asset_id);
      return { task_id: t.id, name: supplyName(t, asset), why: asset ? `${t.title}, ${asset.name}` : t.title };
    });
}
