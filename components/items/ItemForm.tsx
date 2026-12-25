"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/components/ui/Toast";
import { api, messageOf } from "@/lib/client";

type Item = {
  id?: string;
  area_id: string;
  name: string;
  brand?: string | null;
  quantity: number;
  unit: string;
  expiration_date?: string | null;
  purchased_at?: string | null;
  low_stock_threshold?: number | null;
  notes?: string | null;
};

export function ItemForm({
  item,
  areas,
}: {
  item: Partial<Item> & { id?: string; area_id?: string };
  areas: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<Item>({
    area_id: item.area_id ?? areas[0]?.id ?? "",
    name: item.name ?? "",
    brand: item.brand ?? "",
    quantity: item.quantity ?? 1,
    unit: item.unit ?? "count",
    expiration_date: item.expiration_date ?? "",
    purchased_at: item.purchased_at ?? "",
    low_stock_threshold: item.low_stock_threshold ?? null,
    notes: item.notes ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof Item>(k: K, v: Item[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      ...form,
      brand: form.brand || null,
      expiration_date: form.expiration_date || null,
      purchased_at: form.purchased_at || null,
      notes: form.notes || null,
      low_stock_threshold:
        form.low_stock_threshold === null || form.low_stock_threshold === undefined
          ? null
          : Number(form.low_stock_threshold),
    };
    const res = item.id
      ? await fetch(`/api/items/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      : await fetch(`/api/items`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setSaving(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error ?? "Save failed");
      return;
    }
    router.push(`/areas/${form.area_id}`);
    router.refresh();
  }

  async function remove() {
    if (!item.id) return;
    try { await api(`/api/items/${item.id}`, "DELETE"); } catch (e) { return setError(messageOf(e)); }
    router.push(`/areas/${item.area_id}`);
    router.refresh();
    toast(`${item.name} deleted.`, { label: "Undo", run: () => void api(`/api/items/${item.id}/restore`, "POST").then(() => router.refresh(), (e) => toast(messageOf(e))) });
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label className="label" htmlFor="name">Name</label>
        <input id="name" className="input" required maxLength={120}
               value={form.name} onChange={(e) => set("name", e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="brand">Brand</label>
          <input id="brand" className="input" maxLength={80}
                 value={form.brand ?? ""} onChange={(e) => set("brand", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="area">Where</label>
          <select id="area" className="input" value={form.area_id}
                  onChange={(e) => set("area_id", e.target.value)}>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="qty">Quantity</label>
          <input id="qty" className="input" type="number" min={0} step={0.01}
                 value={form.quantity} onChange={(e) => set("quantity", Number(e.target.value))} />
        </div>
        <div>
          <label className="label" htmlFor="unit">Unit</label>
          <input id="unit" className="input" maxLength={20}
                 value={form.unit} onChange={(e) => set("unit", e.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="exp">Expiration</label>
          <input id="exp" className="input" type="date"
                 value={form.expiration_date ?? ""} onChange={(e) => set("expiration_date", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="purchased">Purchased</label>
          <input id="purchased" className="input" type="date"
                 value={form.purchased_at ?? ""} onChange={(e) => set("purchased_at", e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="low">Put it on my shopping list at this many or fewer</label>
        <input id="low" className="input" type="number" min={0} step={0.01}
               value={form.low_stock_threshold ?? ""} onChange={(e) => set("low_stock_threshold", e.target.value === "" ? null : Number(e.target.value))} />
      </div>
      <div>
        <label className="label" htmlFor="notes">Notes</label>
        <textarea id="notes" className="input" rows={3} maxLength={2000}
                  value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </div>
      {error && <p className="text-danger text-sm">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1" type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
        {item.id && (
          <button className="btn-danger" type="button" onClick={remove} aria-label="Delete item">
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
