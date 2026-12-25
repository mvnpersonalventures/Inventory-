/** Calendar-date maths on "YYYY-MM-DD" strings, free of timezone drift. */

const DAY = 86_400_000;

export function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function todayIn(timeZone: string | undefined, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC" }).format(now);
  } catch {
    return toIso(now);
  }
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

export function addDays(date: string, days: number): string {
  return toIso(new Date(Date.parse(date) + days * DAY));
}

export function yearsBetween(from: string, to: string): number {
  return daysBetween(from, to) / 365.25;
}

export function formatDate(date: string | null | undefined): string {
  if (!date) return "Not set";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
}

export function dueLabel(due: string, today: string): string {
  const d = daysBetween(today, due);
  if (d < -1) return `${-d} days overdue`;
  if (d === -1) return "1 day overdue";
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d < 45) return `Due in ${d} days`;
  return `Due ${formatDate(due)}`;
}
