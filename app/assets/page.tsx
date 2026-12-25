import Link from "next/link";
import { Plus } from "lucide-react";
import { RiskLabel, windowText } from "@/components/assets/ForecastText";
import { expectedSpend } from "@/lib/home/forecast";
import { loadHome } from "@/lib/home/load";
import { pageContext } from "@/lib/page";
import { moneyLabel } from "@/lib/utils";

export const metadata = { title: "Appliances and systems" };

export default async function AssetsPage() {
  const { db, household, today } = await pageContext();
  const { assets } = await loadHome(db, household.household_id, today);
  const sorted = [...assets].sort((a, b) => (b.forecast?.risk12m ?? -1) - (a.forecast?.risk12m ?? -1));
  const spend = expectedSpend(assets, today, 5);
  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <h1>Appliances and systems</h1>
        <Link href="/assets/new" className="btn-primary shrink-0"><Plus size={18} /> Add</Link>
      </header>
      {assets.length === 0 ? (
        <p className="card text-muted">Add your fridge, water heater, furnace and roof first. Those four cover the most expensive surprises.</p>
      ) : (
        <>
          <p>
            {spend > 0
              ? <>Expect to spend about <strong>{moneyLabel(spend)}</strong> on replacements in the next 5 years. That is {moneyLabel(spend / 60)} a month if you start saving now.</>
              : "No replacements expected in the next 5 years, based on the install dates you've added."}
          </p>
          <ul className="rows">
            {sorted.map((a) => (
              <li key={a.id}>
                <Link href={`/assets/${a.id}`} className="row">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium truncate">{a.name}</span>
                    <span className="block text-sm text-muted">{[a.place, a.forecast && windowText(a.forecast), a.forecast && moneyLabel(a.forecast.cost)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <RiskLabel forecast={a.forecast} />
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">Forecasts use typical lifespans, age and condition. They are estimates, not inspections.</p>
        </>
      )}
    </div>
  );
}
