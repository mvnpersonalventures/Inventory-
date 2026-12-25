"use client";

import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/client";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
type State = "loading" | "on" | "off" | "blocked" | "install" | "unsupported";

export function Reminders() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      if (!KEY) return setState("unsupported");
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        // iPhones only allow notifications for apps on the Home Screen.
        return setState(/iPhone|iPad/.test(navigator.userAgent) ? "install" : "unsupported");
      }
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.getRegistration();
      setState((await reg?.pushManager.getSubscription()) ? "on" : "off");
    })();
  }, []);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await api("/api/push", "DELETE", { endpoint: existing.endpoint });
        await existing.unsubscribe();
        setState("off");
      } else {
        if ((await Notification.requestPermission()) !== "granted") { setState(Notification.permission === "denied" ? "blocked" : "off"); return; }
        const bytes = Uint8Array.from(atob(KEY!.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
        await api("/api/push", "POST", sub.toJSON());
        setState("on");
      }
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  const help: Partial<Record<State, string>> = {
    blocked: "Notifications are blocked. Allow them for this app in your phone's settings.",
    install: "On iPhone, add this app to your Home Screen first (Share, then Add to Home Screen). Then open it from there.",
    unsupported: KEY ? "This browser doesn't support notifications." : "Reminders aren't set up on this server yet.",
  };
  return (
    <section className="card space-y-2">
      <div className="flex items-center justify-between gap-4">
        <div><h2 id="reminders">Reminders</h2><p className="text-sm text-muted">At most one a day, when upkeep comes due or food is about to expire.</p></div>
        {(state === "on" || state === "off") && (
          <button type="button" role="switch" aria-checked={state === "on"} aria-labelledby="reminders" disabled={busy} onClick={toggle}
            className={`relative h-8 w-14 shrink-0 rounded-full transition ${state === "on" ? "bg-accent" : "bg-muted/50"}`}>
            <span className={`absolute top-1 size-6 rounded-full bg-white transition-all ${state === "on" ? "left-7" : "left-1"}`} />
          </button>
        )}
      </div>
      {help[state] && <p className="text-sm">{help[state]}</p>}
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
    </section>
  );
}
