"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { api, messageOf } from "@/lib/client";
import { daysBetween, formatDate } from "@/lib/dates";

type Item = { id: string; name: string; brand: string | null; quantity: number; unit: string; expiration_date: string | null; is_low: boolean };

export function ItemList({ items, today, empty }: { items: Item[]; today: string; empty: string }) {
  if (items.length === 0) return <p className="card text-muted">{empty}</p>;
  return <ul className="rows">{items.map((it) => <Row key={it.id} item={it} today={today} />)}</ul>;
}

function Row({ item, today }: { item: Item; today: string }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(item.quantity);
  const [saving, setSaving] = useState(false);
  const days = item.expiration_date ? daysBetween(today, item.expiration_date) : null;

  async function change(by: number) {
    const next = Math.max(0, Math.round((quantity + by) * 100) / 100);
    setQuantity(next);
    setSaving(true);
    try {
      const { is_low } = await api<{ is_low: boolean }>(`/api/items/${item.id}`, "PATCH", { quantity: next });
      if (is_low && !item.is_low) toast(`${item.name} is running low. It's on your shopping list.`);
      else if (next === 0 && !is_low) toast(`You're out of ${item.name}.`, { label: "Add to list", run: () => void api("/api/shopping-list", "POST", { name: item.name, unit: item.unit }).then(() => toast("On your shopping list."), (e) => toast(messageOf(e))) });
      router.refresh();
    }
    catch (e) { setQuantity(quantity); alert(messageOf(e)); }
    setSaving(false);
  }

  return (
    <li className="row pr-1">
      <Link href={`/items/${item.id}`} className="min-w-0 flex-1">
        <span className="block font-medium truncate">{item.name}</span>
        <span className="block text-sm text-muted truncate">
          {item.brand && `${item.brand} · `}
          {days !== null && <span className={days < 0 ? "text-danger" : days <= 5 ? "text-warning" : undefined}>{days < 0 ? "expired" : "use by"} {formatDate(item.expiration_date)}</span>}
          {item.is_low && <span className="text-danger">{days !== null && " · "}Running low</span>}
        </span>
      </Link>
      <span className="flex items-center" role="group" aria-label={`Quantity of ${item.name}`}>
        <button type="button" className="grid size-11 place-items-center text-accent disabled:opacity-30" disabled={saving || quantity <= 0} onClick={() => change(-1)} aria-label="One less"><Minus size={18} /></button>
        <output className="min-w-10 text-center text-sm"><span className="block font-semibold tabular-nums">{quantity}</span><span className="block text-xs text-muted">{item.unit === "count" ? "" : item.unit}</span></output>
        <button type="button" className="grid size-11 place-items-center text-accent disabled:opacity-30" disabled={saving} onClick={() => change(1)} aria-label="One more"><Plus size={18} /></button>
      </span>
    </li>
  );
}
