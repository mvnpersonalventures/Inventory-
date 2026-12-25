import { addDays, yearsBetween } from "@/lib/dates";
import { kindOf } from "@/lib/home/catalog";

/**
 * Failure forecast from age, typical life and condition.
 *
 * Service life is modelled as a Weibull distribution whose mean is the typical
 * life. Shape 4 means failures cluster around that age instead of striking at
 * random. Every figure is conditional on the appliance still working today, so
 * a 20-year-old water heater gets a short remaining window, not a negative one.
 */
const SHAPE = 4;
const GAMMA = 0.9064; // Γ(1 + 1/4): converts mean life to the Weibull scale
const CONDITION_LIFE = { good: 1, fair: 0.88, poor: 0.7 } as const;

export type ForecastInput = {
  kind: string;
  installed_on: string | null;
  condition: string;
  life_years: number | null;
  replacement_cost: number | null;
};

export type Forecast = {
  ageYears: number;
  /** Chance of failing in the next 12 months, 0 to 1. */
  risk12m: number;
  /** The middle half of outcomes lands between these dates. */
  earliest: string;
  likely: string;
  latest: string;
  level: "low" | "watch" | "high";
  cost: number;
};

export function forecast(asset: ForecastInput, today: string): Forecast | null {
  if (!asset.installed_on) return null;
  const kind = kindOf(asset.kind);
  const age = Math.max(0, yearsBetween(asset.installed_on, today));
  const life =
    (asset.life_years ?? kind.life) *
    (CONDITION_LIFE[asset.condition as keyof typeof CONDITION_LIFE] ?? 1);
  const scale = life / GAMMA;
  const hazard = (t: number) => (t / scale) ** SHAPE;
  /** Age by which a fraction p of still-working units has failed. */
  const ageAt = (p: number) => scale * (hazard(age) - Math.log(1 - p)) ** (1 / SHAPE);
  const dateAt = (p: number) => addDays(today, Math.round((ageAt(p) - age) * 365.25));

  const risk12m = 1 - Math.exp(hazard(age) - hazard(age + 1));
  return {
    ageYears: age,
    risk12m,
    earliest: dateAt(0.25),
    likely: dateAt(0.5),
    latest: dateAt(0.75),
    level: risk12m >= 0.25 ? "high" : risk12m >= 0.1 ? "watch" : "low",
    cost: asset.replacement_cost ?? kind.cost,
  };
}

/** Expected replacement spend over the next N years, for a sinking fund. */
export function expectedSpend(assets: ForecastInput[], today: string, years: number): number {
  return assets.reduce((sum, a) => {
    const f = forecast(a, today);
    return f && f.likely <= addDays(today, Math.round(years * 365.25)) ? sum + f.cost : sum;
  }, 0);
}
