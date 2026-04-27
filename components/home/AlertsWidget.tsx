import Link from "next/link";
import { daysUntil } from "@/lib/utils";

type Item = { id: string; name: string; expiration_date: string | null; is_low: boolean; area_id: string };

export function AlertsWidget({ items }: { items: Item[] }) {
  const expiringSoon = items
    .filter((i) => {
      const d = daysUntil(i.expiration_date);
      return d !== null && d <= 7;
    })
    .slice(0, 5);
  const lowStock = items.filter((i) => i.is_low).slice(0, 5);

  if (expiringSoon.length === 0 && lowStock.length === 0) return null;

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {expiringSoon.length > 0 && (
        <div className="card border-warning/40">
          <h3 className="text-sm font-semibold mb-2">Expiring soon</h3>
          <ul className="space-y-1 text-sm">
            {expiringSoon.map((it) => {
              const d = daysUntil(it.expiration_date);
              return (
                <li key={it.id} className="flex justify-between">
                  <Link href={`/items/${it.id}`} className="truncate">{it.name}</Link>
                  <span className={d !== null && d < 0 ? "text-danger" : "text-warning"}>
                    {d === null ? "" : d < 0 ? `${-d}d ago` : `${d}d`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {lowStock.length > 0 && (
        <div className="card border-danger/40">
          <h3 className="text-sm font-semibold mb-2">Running low</h3>
          <ul className="space-y-1 text-sm">
            {lowStock.map((it) => (
              <li key={it.id} className="flex justify-between">
                <Link href={`/items/${it.id}`} className="truncate">{it.name}</Link>
                <Link href="/shopping-list" className="text-accent">Add to list</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
