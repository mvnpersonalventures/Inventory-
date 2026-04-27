"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { AREA_ICON_OPTIONS } from "@/components/areas/icons";

type Area = { id: string; name: string; icon: string; color: string; sort_order: number; is_default: boolean };

export function AreasManager({ initial }: { initial: Area[] }) {
  const [areas, setAreas] = useState(initial);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("box");
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    const res = await fetch("/api/areas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), icon }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error ?? "Failed");
      return;
    }
    const created: Area = await res.json();
    setAreas((a) => [...a, created]);
    setName("");
  }

  async function remove(id: string) {
    if (!confirm("Delete this area? Items inside will also be removed.")) return;
    const res = await fetch(`/api/areas/${id}`, { method: "DELETE" });
    if (res.ok) setAreas((a) => a.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {areas.map((a) => (
          <li key={a.id} className="card flex items-center justify-between">
            <span>
              {a.name} {a.is_default && <em className="text-xs text-muted">(default)</em>}
            </span>
            {!a.is_default && (
              <button onClick={() => remove(a.id)} className="text-muted hover:text-danger" aria-label={`Delete ${a.name}`}>
                <Trash2 size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="card space-y-2">
        <h3 className="font-semibold">Add area</h3>
        <input className="input" placeholder="Pantry, Basement Freezer, etc." maxLength={40}
               value={name} onChange={(e) => setName(e.target.value)} />
        <select className="input" value={icon} onChange={(e) => setIcon(e.target.value)}>
          {AREA_ICON_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        {error && <p className="text-danger text-sm">{error}</p>}
        <button className="btn-primary w-full" type="submit">Add</button>
      </form>
    </div>
  );
}
