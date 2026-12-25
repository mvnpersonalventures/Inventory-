import type { Forecast } from "@/lib/home/forecast";

const TONE = { low: "text-muted", watch: "text-warning", high: "text-danger" };
const WORD = { low: "Low risk", watch: "Keep an eye on it", high: "Plan to replace" };

export function RiskLabel({ forecast }: { forecast: Forecast | null }) {
  if (!forecast) return <span className="text-sm text-muted">Add install date</span>;
  return <span className={`text-sm font-medium text-right ${TONE[forecast.level]}`}>{WORD[forecast.level]}</span>;
}

export function windowText(f: Forecast): string {
  const a = f.earliest.slice(0, 4);
  const b = f.latest.slice(0, 4);
  return a === b ? `likely ${a}` : `likely ${a} to ${b}`;
}
