"use client";

import { useState } from "react";
import { enterHome } from "@/components/homes/HomeSwitcher";
import { api, messageOf } from "@/lib/client";

export function JoinHome({ id, name }: { id: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function join() {
    setBusy(true);
    setError(null);
    try { await api("/api/invites/accept", "POST", { id }); enterHome(); } catch (e) { setError(messageOf(e)); setBusy(false); }
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={join}>{busy ? "Joining…" : `Join ${name}`}</button>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
    </div>
  );
}
