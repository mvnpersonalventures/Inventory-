"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { api } from "@/lib/client";

/** Also removes this home's saved pages, chat and reminders from the device. */
export function SignOut() {
  const [error, setError] = useState(false);
  async function leave() {
    setError(false);
    try {
      sessionStorage.clear(); localStorage.clear();
      const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
      if (sub) { await api("/api/push", "DELETE", { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    } catch { /* signing out matters more */ }
    // End the session before clearing: leaving the page makes the service worker
    // refresh its offline copies, which must find nobody signed in.
    const res = await fetch("/api/auth/sign-out", { method: "POST", redirect: "manual" }).catch(() => null);
    if (!res) return setError(true);
    navigator.serviceWorker?.controller?.postMessage("signed-out");
    try { await Promise.all((await caches.keys()).map((k) => caches.delete(k))); } catch { /* not available */ }
    window.location.assign("/sign-in");
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn-danger w-full" onClick={leave}><LogOut size={18} aria-hidden /> Sign out</button>
      {error && <p role="alert" className="text-danger text-sm">You&apos;re offline. Connect to sign out.</p>}
    </div>
  );
}
