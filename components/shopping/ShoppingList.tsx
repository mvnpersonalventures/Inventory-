"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { api, messageOf } from "@/lib/client";

type Row = { id: string; name: string; quantity: number; unit: string; completed_at: string | null; stocked_at: string | null; task_id: string | null; auto: boolean };
type Need = { task_id: string; name: string; why: string };
type Place = { id: string; name: string };
const amount = (r: Row) => (r.unit === "count" ? (r.quantity === 1 ? "" : `${r.quantity}`) : `${r.quantity} ${r.unit}`);

export function ShoppingList({ items, needs, places }: { items: Row[]; needs: Need[]; places: Place[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Rows ticked a moment ago, shown at once while the server catches up. */
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [spots, setSpots] = useState<Record<string, string>>({});

  const bought = (r: Row) => flipped[r.id] ?? Boolean(r.completed_at);
  const open = items.filter((r) => !bought(r));
  const loose = items.filter((r) => bought(r) && r.completed_at && !r.stocked_at);
  const done = items.filter((r) => bought(r) && !loose.includes(r));

  const guess = (r: Row) => spots[r.id] ?? places.find((p) => (r.task_id ? /utility|garage|closet/i : /pantry|kitchen/i).test(p.name))?.id ?? places[0]?.id ?? "";

  async function run(action: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    let ok = true;
    try { await action(); router.refresh(); } catch (e) { ok = false; setError(messageOf(e)); }
    setBusy(false);
    return ok;
  }
  const add = (body: object) => run(() => api("/api/shopping-list", "POST", body));

  async function toggle(r: Row, completed: boolean) {
    setFlipped((f) => ({ ...f, [r.id]: completed }));
    await run(async () => {
      const { area_id } = await api<{ area_id: string | null }>(`/api/shopping-list/${r.id}`, "PATCH", { completed });
      const place = places.find((p) => p.id === area_id);
      if (place) toast(`${r.name} added to ${place.name}.`, { label: "Undo", run: () => void toggle(r, false) });
    });
    // The refreshed list is the truth from here on.
    setFlipped(({ [r.id]: _, ...rest }) => rest);
  }

  async function remove(r: Row) {
    if (!(await run(() => api(`/api/shopping-list/${r.id}`, "DELETE")))) return;
    if (!bought(r)) toast(`${r.name} removed.`, { label: "Undo", run: () => void add({ name: r.name, quantity: r.quantity, unit: r.unit, task_id: r.task_id }) });
  }

  const row = (r: Row) => (
    <li key={r.id} className="row">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input type="checkbox" aria-label={bought(r) ? `Put ${r.name} back on the list` : `Got ${r.name}`} className="size-6 shrink-0 accent-accent" checked={bought(r)} onChange={() => toggle(r, !bought(r))} />
        <span className={bought(r) ? "text-muted line-through" : ""}>{r.name} <span className="text-sm text-muted">{amount(r)}</span>
          {r.auto && !bought(r) && <span className="block text-sm text-muted">Running low</span>}
        </span>
      </label>
      <button type="button" onClick={() => remove(r)} className="-m-2 min-h-11 p-2 text-sm text-muted hover:text-danger" aria-label={`Remove ${r.name}`}>Remove</button>
    </li>
  );

  return (
    <div className="space-y-5">
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && (await add({ name: name.trim() }))) setName(""); }}>
        <input className="input flex-1" placeholder="Add item" aria-label="Add item" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} enterKeyHint="done" />
        <button className="btn-primary" type="submit" disabled={busy} aria-label="Add"><Plus size={18} /></button>
      </form>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}

      {open.length > 0 && <ul className="rows">{open.map(row)}</ul>}
      {items.length + needs.length === 0 && <p className="card text-muted">Your list is empty. Things that run low show up here on their own.</p>}

      {loose.length > 0 && (
        <section className="space-y-2">
          <h2>Put these away</h2>
          <ul className="rows">
            {loose.map((r) => (
              <li key={r.id} className="row">
                <input type="checkbox" aria-label={`Put ${r.name} back on the list`} className="size-6 shrink-0 accent-accent" checked onChange={() => toggle(r, false)} />
                <span className="min-w-0 flex-1">{r.name} <span className="text-sm text-muted">{amount(r)}</span></span>
                <select className="input w-36 shrink-0" aria-label={`Where ${r.name} goes`} value={guess(r)} onChange={(e) => setSpots({ ...spots, [r.id]: e.target.value })}>
                  {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  <option value="">Don&apos;t track</option>
                </select>
              </li>
            ))}
          </ul>
          <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => run(() => api("/api/shopping-list/put-away", "POST", { rows: loose.map((r) => ({ id: r.id, area_id: guess(r) || null })) }))}>
            Add to inventory
          </button>
        </section>
      )}

      {needs.length > 0 && (
        <section className="space-y-2">
          <h2>For upkeep due soon</h2>
          <ul className="rows">
            {needs.map((n) => (
              <li key={n.task_id} className="row">
                <span className="min-w-0 flex-1"><span className="block font-medium">{n.name}</span><span className="block text-sm text-muted">{n.why}</span></span>
                <button type="button" className="btn-secondary" disabled={busy} aria-label={`Add ${n.name}`} onClick={() => add({ name: n.name, task_id: n.task_id })}>Add</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 text-sm text-muted">Bought in the last 30 days ({done.length})</summary>
          <ul className="rows mt-2">{done.map(row)}</ul>
        </details>
      )}
    </div>
  );
}
