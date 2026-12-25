"use client";

import { useState } from "react";

export function InviteForm() {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [copied, setCopied] = useState(false);

  async function share() {
    try {
      if (navigator.share) await navigator.share({ url: link! });
      else { await navigator.clipboard.writeText(link!); setCopied(true); }
    } catch { /* they closed the share sheet */ }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setLoading(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error ?? "Failed");
      return;
    }
    const data = await res.json();
    setLink(data.url);
    setCopied(false);
    setEmail("");
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <input
          className="input flex-1"
          type="email"
          placeholder="family@example.com"
          aria-label="Their email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="btn-primary" disabled={loading} type="submit">
          {loading ? "…" : "Invite"}
        </button>
      </div>
      {error && <p className="text-danger text-sm">{error}</p>}
      {link && (
        <div className="card space-y-2">
          <p>Send them this link. It only works for that email address.</p>
          <p className="text-sm break-all text-muted">{link}</p>
          <button type="button" className="btn-secondary w-full" onClick={share}>{copied ? "Copied" : "Share link"}</button>
        </div>
      )}
    </form>
  );
}
