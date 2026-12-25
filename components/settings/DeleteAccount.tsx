"use client";

import { useState } from "react";
import { api, messageOf } from "@/lib/client";

export function DeleteAccount() {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/account", "DELETE", { confirm: typed });
      // The session is dead already. This clears its cookie and saved pages.
      await fetch("/api/auth/sign-out", { method: "POST", redirect: "manual" }).catch(() => null);
      navigator.serviceWorker?.controller?.postMessage("signed-out");
      try { sessionStorage.clear(); localStorage.clear(); await Promise.all((await caches.keys()).map((k) => caches.delete(k))); } catch { /* not available */ }
      window.location.assign("/sign-in");
    } catch (e) { setError(messageOf(e)); setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="confirm">Type DELETE to confirm</label>
        <input id="confirm" className="input" autoComplete="off" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      <button className="btn-danger w-full" disabled={typed !== "DELETE" || busy}>{busy ? "Deleting…" : "Delete my account"}</button>
    </form>
  );
}
