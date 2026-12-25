import { addDays } from "@/lib/dates";

export type WorkItem = {
  id: string;
  source: "maintenance" | "project";
  title: string;
  place: string | null;
  due: string | null;
  minutes: number | null;
  cost: number | null;
  priority: number;
  /** A spare for this job: in stock, or on the shopping list. */
  part?: "have" | "listed";
  /** Projects only, so finishing one can be undone. */
  status?: string;
};

/** Lower sorts first: overdue work, then high priority, then nearest date. */
function urgency(w: WorkItem, today: string): number {
  const base = w.priority * 30;
  if (!w.due) return base + 60;
  if (w.due < today) return base - 100;
  return w.due <= addDays(today, 14) ? base - 40 : base + 90;
}

export function sortWork(work: WorkItem[], today: string): WorkItem[] {
  return [...work].sort(
    (a, b) =>
      urgency(a, today) - urgency(b, today) ||
      (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
      a.title.localeCompare(b.title),
  );
}

/** Fill a block of free time with the most urgent work that fits. */
export function fitTime(work: WorkItem[], minutes: number, today: string): WorkItem[] {
  let left = minutes;
  const horizon = addDays(today, 45);
  const picked: WorkItem[] = [];
  for (const w of sortWork(work, today)) {
    // Work without an estimate can't be promised to fit; upkeep that isn't
    // due for months is not a good use of a free afternoon.
    if (!w.minutes || w.minutes > left) continue;
    if (w.source === "maintenance" && w.due && w.due > horizon) continue;
    picked.push(w);
    left -= w.minutes;
  }
  return picked;
}
