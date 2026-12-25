"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";

const subscribe = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => { window.removeEventListener("online", fn); window.removeEventListener("offline", fn); };
};

/** Things that make the web app behave like an installed one. */
export function AppRuntime() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const signedOut = usePathname().startsWith("/sign-in");

  useEffect(() => {
    // The server needs the phone's timezone to know what "today" means.
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    // Refresh the offline copies now and whenever the app goes to the background.
    const warm = () => void navigator.serviceWorker.ready.then((r) => r.active?.postMessage("warm"));
    const onHide = () => document.visibilityState === "hidden" && !signedOut && warm();
    navigator.serviceWorker.register("/sw.js").then(() => { if (!signedOut) warm(); }, (e) => console.warn("service worker", e));
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [signedOut]);

  if (online) return null;
  return <p role="status" className="flex items-center justify-center gap-2 bg-fg px-4 py-2 text-sm text-bg"><WifiOff size={16} aria-hidden /> Offline. Showing your last saved copy.</p>;
}
