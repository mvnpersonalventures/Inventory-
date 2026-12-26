// Offline reading and push reminders. Pages always come from the network when
// there is one, so nobody sees stale stock. Changes are never queued offline:
// replaying them later could overwrite what someone else in the home did.

const STATIC = "static-v3";
const PAGES = "pages-v3"; // private: cleared on sign-out (see SignOut.tsx)
const KEEP_OFFLINE = ["/", "/plan", "/inventory", "/shopping-list", "/info"];

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Goes up at sign-out, so a page already being fetched is not saved afterwards.
let session = 0;

async function remember(cacheName, request, response, startedIn = session) {
  if (startedIn !== session) return response;
  // A redirect means the session ended. Keep the last good copy instead.
  if (response.ok && !response.redirected) await (await caches.open(cacheName)).put(request, response.clone());
  return response;
}

async function keep(assets) {
  const cache = await caches.open(STATIC);
  await Promise.allSettled(assets.map(async (a) => (await cache.match(a)) || cache.add(a)));
}

self.addEventListener("message", (event) => {
  // Code a page loads later, like the 3D house, isn't named in its HTML.
  if (Array.isArray(event.data?.keep)) event.waitUntil(keep(event.data.keep.filter((p) => typeof p === "string" && p.startsWith("/_next/static/"))));
  if (event.data === "signed-out") {
    session++;
    event.waitUntil(caches.delete(PAGES));
  }
  if (event.data !== "warm") return;
  const startedIn = session;
  event.waitUntil(Promise.allSettled(KEEP_OFFLINE.map(async (path) => {
    const response = await fetch(path, { credentials: "same-origin" });
    const html = await response.clone().text();
    await remember(PAGES, path, response, startedIn);
    // The page is no use offline without the scripts and styles it names.
    const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\ )]+/g) ?? [])];
    await keep(assets);
  })));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Built files have their hash in the name, so a cached copy is always right.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => remember(STATIC, request, r))));
    return;
  }
  if (request.mode === "navigate") {
    const startedIn = session;
    event.respondWith(
      fetch(request).then((r) => remember(PAGES, request, r, startedIn)).catch(async () =>
        (await caches.match(request)) ||
        new Response(
          "<!doctype html><meta name=viewport content='width=device-width'><title>Offline</title><body style='font:17px system-ui;padding:3rem 1.5rem;max-width:30rem;margin:auto'><h1>You're offline</h1><p>This page hasn't been saved on this device. Your to-dos, inventory and shopping list are available from <a href='/'>Home</a>.</p>",
          { status: 503, headers: { "Content-Type": "text/html" } },
        ),
      ),
    );
  }
});

self.addEventListener("push", (event) => {
  let message = {};
  try { message = event.data.json(); } catch { /* show the default */ }
  event.waitUntil(self.registration.showNotification(message.title || "Home", {
    body: message.body, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: "daily", data: { url: message.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data.url, self.location.origin);
  event.waitUntil(self.clients.matchAll({ type: "window" }).then(async (open) => {
    const client = open[0];
    if (!client) return self.clients.openWindow(target);
    await client.focus();
    return client.navigate(target);
  }));
});
