"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { api, messageOf } from "@/lib/client";

type Row = { id: string; name: string; quantity: number; unit: string; completed_at: string | null };

export function ShoppingList({ initial }: { initial: Row[] }) {
  const [items, setItems] = useState(initial);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const created = await api<Row>("/api/shopping-list", "POST", { name: name.trim(), quantity: 1, unit: "count" });
      setItems((rows) => [created, ...rows]);
      setName("");
    } catch (e) { setError(messageOf(e)); }
    setAdding(false);
  }

  /** Show the change at once; put it back if the server refuses it. */
  async function save(before: Row[], action: () => Promise<unknown>) {
    setError(null);
    try { await action(); } catch (e) { setItems(before); setError(messageOf(e)); }
  }

  async function toggle(id: string, completed: boolean) {
    const before = items;
    setItems((rows) =>
      rows.map((r) => (r.id === id ? { ...r, completed_at: completed ? new Date().toISOString() : null } : r)),
    );
    await save(before, () => api(`/api/shopping-list/${id}`, "PATCH", { completed }));
  }

  async function remove(id: string) {
    const before = items;
    setItems((rows) => rows.filter((r) => r.id !== id));
    await save(before, () => api(`/api/shopping-list/${id}`, "DELETE"));
  }

  const open = items.filter((i) => !i.completed_at);
  const done = items.filter((i) => i.completed_at);

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex gap-2">
        <input
          className="input flex-1"
          placeholder="Add item"
          aria-label="Add item"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
        />
        <button className="btn-primary" type="submit" disabled={adding} aria-label="Add">
          <Plus size={18} />
        </button>
      </form>

      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      {items.length === 0 && <p className="card text-muted">Your list is empty. Add something, or ask what you need for a meal or a party.</p>}
      <ul className={open.length ? "rows" : ""}>
        {open.map((it) => (
          <li key={it.id} className="row">
            <input type="checkbox" aria-label={`Got ${it.name}`} className="size-6 accent-accent" onChange={() => toggle(it.id, true)} />
            <span className="flex-1">{it.name} <span className="text-xs text-muted">{it.quantity} {it.unit}</span></span>
            <button onClick={() => remove(it.id)} className="text-muted text-sm p-2 -m-2 hover:text-danger">Remove</button>
          </li>
        ))}
      </ul>

      {done.length > 0 && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer">Completed ({done.length})</summary>
          <ul className="rows mt-2">
            {done.map((it) => (
              <li key={it.id} className="row">
                <input type="checkbox" aria-label={`Put ${it.name} back on the list`} className="size-6 accent-accent" checked onChange={() => toggle(it.id, false)} />
                <span className="flex-1 line-through">{it.name}</span>
                <button onClick={() => remove(it.id)} className="text-muted text-sm p-2 -m-2 hover:text-danger">Remove</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
