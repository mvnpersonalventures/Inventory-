"use client";

import { useState } from "react";
import { enterHome } from "@/components/homes/HomeSwitcher";
import { api, messageOf } from "@/lib/client";

export function CreateHome({ first }: { first: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/households", "POST", { name: new FormData(e.currentTarget).get("name") });
      enterHome("/house");
    } catch (e) { setError(messageOf(e)); setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="name">Home name</label>
        <input id="name" name="name" defaultValue={first ? "Our Home" : ""} placeholder="Lake house" className="input" maxLength={80} required />
      </div>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Setting up…" : "Continue"}</button>
    </form>
  );
}
