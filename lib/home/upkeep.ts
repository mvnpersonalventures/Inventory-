import { addDays } from "@/lib/dates";
import { kindOf } from "@/lib/home/catalog";

/** The upkeep schedule that comes with a kind of appliance. */
export function starterTasks(kind: string, installedOn: string | null, today: string) {
  return kindOf(kind).maintenance.map((m, i) => {
    // We don't know when it was last done. Count from installation if that is
    // recent; otherwise ask soon, spaced out so one new appliance doesn't
    // fill a whole weekend.
    const fromInstall = installedOn ? addDays(installedOn, m.days) : null;
    return {
      title: m.title, interval_days: m.days, est_minutes: m.minutes, est_cost: m.cost, supplies: m.supplies ?? null,
      next_due_on: fromInstall && fromInstall > today ? fromInstall : addDays(today, Math.min(7 + i * 14, m.days)),
    };
  });
}
