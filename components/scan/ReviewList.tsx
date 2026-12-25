"use client";

import { useMemo, useState } from "react";

export type Detection = {
  id: string;
  name: string;
  brand: string | null;
  quantity: number;
  unit: string;
  expiration_date: string | null;
  category_guess: string | null;
  confidence: number | null;
  evidence: string | null;
};

export type Decision = {
  detection_id: string;
  accepted: boolean;
  name?: string;
  brand?: string | null;
  quantity?: number;
  unit?: string;
  expiration_date?: string | null;
};

export function ReviewList({
  detections,
  onSubmit,
}: {
  detections: Detection[];
  onSubmit: (decisions: Decision[], mode: "count" | "add") => void | Promise<void>;
}) {
  const initial = useMemo<Record<string, Decision>>(() => {
    const map: Record<string, Decision> = {};
    for (const d of detections) {
      map[d.id] = { detection_id: d.id, accepted: (d.confidence ?? 1) >= 0.4 };
    }
    return map;
  }, [detections]);
  const [decisions, setDecisions] = useState<Record<string, Decision>>(initial);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"count" | "add">("count");

  function toggle(id: string) {
    setDecisions((d) => ({ ...d, [id]: { ...d[id]!, accepted: !d[id]!.accepted } }));
  }
  function override<K extends keyof Decision>(id: string, field: K, value: Decision[K]) {
    setDecisions((d) => ({ ...d, [id]: { ...d[id]!, [field]: value } }));
  }

  async function save() {
    setSaving(true);
    await onSubmit(Object.values(decisions), mode);
    setSaving(false);
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Found {detections.length}. Untick anything wrong and fix what needs fixing.
      </p>
      <fieldset className="rows">
        <legend className="sr-only">What do these photos show?</legend>
        {([["count", "Everything that's there now", "Sets quantities to what was found"], ["add", "New groceries going in", "Adds to what you already have"]] as const).map(([value, title, detail]) => (
          <label key={value} className="row cursor-pointer">
            <input type="radio" name="mode" className="size-5 accent-accent" checked={mode === value} onChange={() => setMode(value)} />
            <span><span className="block font-medium">{title}</span><span className="block text-sm text-muted">{detail}</span></span>
          </label>
        ))}
      </fieldset>
      <ul className="space-y-2">
        {detections.map((d) => {
          const dec = decisions[d.id]!;
          return (
            <li key={d.id} className={`card ${dec.accepted ? "border-accent/50" : "opacity-60"}`}>
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={dec.accepted}
                  onChange={() => toggle(d.id)}
                  className="size-5 accent-accent"
                  aria-label={`Accept ${d.name}`}
                />
                <div className="flex-1 min-w-0">
                  <input
                    className="font-medium bg-transparent w-full min-h-9 text-base"
                    aria-label="Name"
                    value={dec.name ?? d.name}
                    onChange={(e) => override(d.id, "name", e.target.value)}
                  />
                  <p className="text-xs text-muted truncate">
                    {d.brand ? `${d.brand} · ` : ""}
                    {d.confidence !== null ? `${Math.round(d.confidence * 100)}% confident` : ""}
                    {d.evidence ? ` · ${d.evidence}` : ""}
                  </p>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-[1fr_1fr_1.7fr] gap-2 text-sm">
                <label className="text-xs text-muted">
                  Qty
                  <input
                    className="input mt-1 px-2"
                    type="number" min={0} step={0.1}
                    value={dec.quantity ?? d.quantity}
                    onChange={(e) => override(d.id, "quantity", Number(e.target.value))}
                  />
                </label>
                <label className="text-xs text-muted">
                  Unit
                  <input
                    className="input mt-1 px-2"
                    value={dec.unit ?? d.unit}
                    onChange={(e) => override(d.id, "unit", e.target.value)}
                  />
                </label>
                <label className="text-xs text-muted">
                  Expires
                  <input
                    className="input mt-1 px-2"
                    type="date"
                    value={(dec.expiration_date === undefined ? d.expiration_date : dec.expiration_date) ?? ""}
                    onChange={(e) => override(d.id, "expiration_date", e.target.value || null)}
                  />
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <button className="btn-primary w-full" onClick={save} disabled={saving || !Object.values(decisions).some((d) => d.accepted)}>
        {saving ? "Saving…" : `Save ${Object.values(decisions).filter((d) => d.accepted).length} items`}
      </button>
    </div>
  );
}
