"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

type Row = { id: string; name: string; quantity: number; unit: string; completed_at: string | null };

export function ShoppingList({ initial }: { initial: Row[] }) {
  const [items, setItems] = useState(initial);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    const res = await fetch("/api/shopping-list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), quantity: 1, unit: "count" }),
    });
    setAdding(false);
    if (res.ok) {
      const created = await res.json();
      setItems((rows) => [created, ...rows]);
      setName("");
    }
  }

  async function toggle(id: string, completed: boolean) {
    setItems((rows) =>
      rows.map((r) => (r.id === id ? { ...r, completed_at: completed ? new Date().toISOString() : null } : r)),
    );
    await fetch(`/api/shopping-list/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed }),
    });
  }

  async function remove(id: string) {
    setItems((rows) => rows.filter((r) => r.id !== id));
    await fetch(`/api/shopping-list/${id}`, { method: "DELETE" });
  }

  const open = items.filter((i) => !i.completed_at);
  const done = items.filter((i) => i.completed_at);

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex gap-2">
        <input
          className="input flex-1"
          placeholder="Add item…"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
        />
        <button className="btn-primary" type="submit" disabled={adding}>
          <Plus size={18} />
        </button>
      </form>

      <ul className="space-y-2">
        {open.map((it) => (
          <li key={it.id} className="card flex items-center gap-3">
            <input type="checkbox" className="size-5" onChange={() => toggle(it.id, true)} />
            <span className="flex-1">{it.name} <span className="text-xs text-muted">{it.quantity} {it.unit}</span></span>
            <button onClick={() => remove(it.id)} className="text-muted text-xs hover:text-danger">Remove</button>
          </li>
        ))}
      </ul>

      {done.length > 0 && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer">Completed ({done.length})</summary>
          <ul className="space-y-2 mt-2">
            {done.map((it) => (
              <li key={it.id} className="card flex items-center gap-3">
                <input type="checkbox" className="size-5" checked readOnly onChange={() => toggle(it.id, false)} />
                <span className="flex-1 line-through">{it.name}</span>
                <button onClick={() => remove(it.id)} className="text-muted text-xs hover:text-danger">Remove</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
