"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ResolvedSuggestions } from "@/lib/assistant/tools";
import { api, messageOf } from "@/lib/client";
import { minutesLabel, moneyLabel } from "@/lib/utils";

export function SuggestionCard({ suggestions: { shopping, projects } }: { suggestions: ResolvedSuggestions }) {
  if (!shopping.length && !projects.length) return null;
  return (
    <div className="space-y-3">
      {shopping.length > 0 && (
        <Checklist title="Shopping list" href="/shopping-list"
          rows={shopping.map((s) => ({ label: s.name, detail: `${s.quantity} ${s.unit}` }))}
          save={(on) => api("/api/shopping-list", "POST", shopping.filter((_, i) => on[i]))} />
      )}
      {projects.length > 0 && (
        <Checklist title="To-dos" href="/plan"
          rows={projects.map((p) => ({ label: p.title, detail: [p.room, minutesLabel(p.est_minutes), moneyLabel(p.est_cost)].filter(Boolean).join(" · ") }))}
          save={async (on) => {
            for (const [i, { title, kind, area_id, est_minutes, est_cost }] of projects.entries())
              if (on[i]) { await api("/api/projects", "POST", { title, kind, area_id, est_minutes, est_cost }); on[i] = false; }
          }} />
      )}
    </div>
  );
}

function Checklist({ title, href, rows, save }: { title: string; href: string; rows: { label: string; detail: string }[]; save: (on: boolean[]) => Promise<unknown> }) {
  const router = useRouter();
  const [on, setOn] = useState(() => rows.map(() => true));
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const count = on.filter(Boolean).length;
  async function add() {
    setState("busy");
    setError(null);
    const pending = [...on];
    try { await save(pending); setState("done"); router.refresh(); }
    // `pending` has already-saved rows cleared, so a retry can't duplicate them.
    catch (e) { setOn(pending); setError(messageOf(e)); setState("idle"); }
  }
  return (
    <section className="rows" aria-label={title}>
      <h2 className="px-4 py-3">{title}</h2>
      <ul className="divide-y divide-border">
        {rows.map((r, i) => (
          <li key={i}><label className="row cursor-pointer">
            <input type="checkbox" className="size-5 accent-accent" checked={on[i]} disabled={state !== "idle"} onChange={() => setOn((o) => o.map((v, j) => (j === i ? !v : v)))} />
            <span className="flex-1">{r.label}</span><span className="text-sm text-muted text-right">{r.detail}</span>
          </label></li>
        ))}
      </ul>
      <div className="p-3">
        {error && <p role="alert" className="text-danger text-sm pb-2">{error}</p>}
        {state === "done" ? <Link href={href} className="btn-secondary w-full">Added. Open list</Link>
          : <button type="button" className="btn-primary w-full" disabled={state === "busy" || count === 0} onClick={add}>{state === "busy" ? "Adding…" : `Add ${count}`}</button>}
      </div>
    </section>
  );
}
