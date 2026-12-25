"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

function SignInForm() {
  const raw = useSearchParams().get("next") ?? "/";
  const next = /^\/(?![/\\])/.test(raw) ? raw : "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [resent, setResent] = useState(false);

  async function send(e: React.SyntheticEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({
      email, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) setError(error.status === 429 ? "Too many tries. Wait a minute, then try again." : "Couldn't send the email. Check the address and try again.");
    else { setResent(sent); setSent(true); }
  }

  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = (new FormData(e.currentTarget).get("code") as string).replace(/\s/g, "");
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ email, token, type: "email" });
    if (error) { setBusy(false); return setError("That code is wrong or has expired."); }
    // A full load, so the server sees the new session cookie.
    window.location.assign(next);
  }

  if (sent) {
    return (
      <form onSubmit={verify} className="space-y-4">
        <p role="status">{resent ? "We sent a new code" : "We emailed a code"} to <strong>{email}</strong>. It can take a minute. Check spam too.</p>
        <div>
          <label className="label" htmlFor="code">Code</label>
          {/* A code, not only a link: on iPhone, email links open in Safari and
              would sign in the browser instead of the installed app. */}
          <input id="code" name="code" className="input text-center text-2xl tracking-[0.3em] tabular-nums" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" maxLength={12} required autoFocus />
        </div>
        {error && <p role="alert" className="text-danger text-sm">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
        <button type="button" className="btn-secondary w-full" disabled={busy} onClick={send}>Send a new code</button>
        <button type="button" className="btn w-full text-muted" onClick={() => { setSent(false); setResent(false); setError(null); }}>Use a different email</button>
      </form>
    );
  }
  return (
    <form onSubmit={send} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@example.com" />
      </div>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Sending…" : "Email me a code"}</button>
    </form>
  );
}

export default function SignInPage() {
  return (
    <div className="mx-auto max-w-sm pt-[18dvh] space-y-8">
      <div>
        <h1 className="text-4xl">Whole Home</h1>
        <p className="text-muted mt-2">Your whole home in one place: rooms, appliances, upkeep, projects and what&apos;s in the fridge.</p>
      </div>
      <Suspense><SignInForm /></Suspense>
    </div>
  );
}
