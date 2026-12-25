import { notFound } from "next/navigation";
import { AssetActions } from "@/components/assets/AssetActions";
import { AssetForm } from "@/components/assets/AssetForm";
import { WorkRow } from "@/components/plan/WorkRow";
import { formatDate } from "@/lib/dates";
import { loadHome } from "@/lib/home/load";
import { pageContext } from "@/lib/page";
import { moneyLabel } from "@/lib/utils";

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, household, today } = await pageContext();
  const { assets, areas, tasks, parts } = await loadHome(db, household.household_id, today);
  const asset = assets.find((a) => a.id === id);
  if (!asset) notFound();
  const mine = tasks.filter((t) => t.asset_id === id);
  const { data: log } = mine.length
    ? await db.from("maintenance_log").select("id, task_id, done_on, cost").in("task_id", mine.map((t) => t.id)).order("done_on", { ascending: false }).limit(20)
    : { data: [] };
  const f = asset.forecast;
  const risk = f ? Math.round(f.risk12m * 100) : 0;
  return (
    <div className="space-y-6">
      <header>
        <h1>{asset.name}</h1>
        <p className="text-muted">{[asset.brand, asset.model, asset.place].filter(Boolean).join(" · ")}</p>
      </header>
      <section className="card space-y-1">
        {f ? (
          <>
            <p className="text-lg font-semibold text-balance">
              {risk < 1 ? "Very unlikely" : `About ${risk} in 100 chance`} to fail in the next year
            </p>
            <p className="text-muted">
              It is {f.ageYears < 1 ? "less than a year" : `${Math.round(f.ageYears)} ${Math.round(f.ageYears) === 1 ? "year" : "years"}`} old. Half of similar units fail between {formatDate(f.earliest)} and {formatDate(f.latest)}. Replacing it costs around {moneyLabel(f.cost)}.
            </p>
            {asset.warranty_until && <p className="text-muted">Warranty {asset.warranty_until < today ? "ended" : "runs until"} {formatDate(asset.warranty_until)}.</p>}
          </>
        ) : <p>Add an install date below to see when it will likely need replacing.</p>}
      </section>
      {mine.length > 0 && (
        <section className="space-y-2">
          <h2>Upkeep</h2>
          <ul className="rows">
            {mine.map((t) => <WorkRow key={t.id} today={today} work={{ id: t.id, source: "maintenance", title: t.title, place: t.supplies, due: t.next_due_on, minutes: t.est_minutes, cost: t.est_cost, priority: 2, part: parts[t.id] }} />)}
          </ul>
        </section>
      )}
      {log && log.length > 0 && (
        <section className="space-y-2">
          <h2>History</h2>
          <ul className="rows">{log.map((l) => <li key={l.id} className="row justify-between"><span>{mine.find((t) => t.id === l.task_id)?.title}</span><span className="text-muted text-sm">{formatDate(l.done_on)}</span></li>)}</ul>
        </section>
      )}
      <section className="space-y-3"><h2>Details</h2><AssetForm asset={asset} areas={areas.filter((a) => a.kind !== "storage")} key={asset.updated_at} /></section>
      <AssetActions id={asset.id} name={asset.name} today={today} />
    </div>
  );
}
