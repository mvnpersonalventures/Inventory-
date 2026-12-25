"use client";

import { useState } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { api, messageOf } from "@/lib/client";

type Check = { name: string; ok: boolean; note: string };

export function SetupCheck() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    setError(null);
    try { setChecks((await api<{ checks: Check[] }>("/api/setup-check", "POST")).checks); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  }
  return (
    <div className="space-y-5">
      <header><h1>Setup check</h1><p className="mt-1 text-muted">Tests each service this app depends on. Uses less than a cent of Claude.</p></header>
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={run}>{busy ? "Checking…" : checks ? "Check again" : "Run the check"}</button>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {checks && (
        <ul className="rows" role="status">
          {checks.map((c) => (
            <li key={c.name} className="row">
              {c.ok ? <CircleCheck className="shrink-0 text-accent" aria-label="Working" /> : <CircleX className="shrink-0 text-danger" aria-label="Needs attention" />}
              <span><span className="block font-medium">{c.name}</span><span className="block text-sm text-muted">{c.note}</span></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
