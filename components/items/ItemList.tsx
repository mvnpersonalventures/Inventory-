import Link from "next/link";
import { formatDate, daysUntil } from "@/lib/utils";

type Item = {
  id: string;
  name: string;
  brand: string | null;
  quantity: number;
  unit: string;
  expiration_date: string | null;
  is_low: boolean;
  primary_photo_path: string | null;
};

export function ItemList({ items }: { items: Item[] }) {
  if (items.length === 0) {
    return (
      <div className="card text-center text-muted">
        No items yet. Tap <strong>Scan</strong> to capture this area.
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {items.map((it) => {
        const d = daysUntil(it.expiration_date);
        const expSoon = d !== null && d <= 7;
        return (
          <li key={it.id}>
            <Link href={`/items/${it.id}`} className="card flex items-center justify-between gap-3 hover:border-accent/40">
              <div className="min-w-0">
                <p className="font-medium truncate">{it.name}</p>
                <p className="text-xs text-muted truncate">
                  {it.brand ? `${it.brand} · ` : ""}
                  {it.quantity} {it.unit}
                  {it.expiration_date ? ` · exp ${formatDate(it.expiration_date)}` : ""}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 text-xs">
                {it.is_low && <span className="text-danger">Low</span>}
                {expSoon && <span className="text-warning">{d! < 0 ? `${-d!}d ago` : `${d}d`}</span>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
