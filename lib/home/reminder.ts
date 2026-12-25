import { addDays } from "@/lib/dates";

type Due = { title: string; next_due_on: string };
type Food = { name: string; expiration_date: string | null };

/**
 * One short message per day at most, and only when something new came up since
 * the last one. Repeating the same overdue list daily teaches people to mute it.
 */
export function buildReminder(tasks: Due[], food: Food[], lastNotified: string | null, today: string) {
  const since = lastNotified ?? addDays(today, -1);
  const due = tasks.filter((t) => t.next_due_on > since && t.next_due_on <= today);
  const expiring = food.filter((f) => f.expiration_date && f.expiration_date > addDays(since, 2) && f.expiration_date <= addDays(today, 2));
  if (due.length + expiring.length === 0) return null;
  const list = (names: string[]) => names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");
  return {
    title: due.length ? (due.length === 1 ? "1 job due at home" : `${due.length} jobs due at home`) : "Use it soon",
    body: [due.length && list(due.map((t) => t.title)), expiring.length && `Expiring: ${list(expiring.map((f) => f.name))}`].filter(Boolean).join(". "),
    url: due.length ? "/plan" : "/inventory",
  };
}
