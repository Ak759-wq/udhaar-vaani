/* Udhaar Vaani service worker: caches the app shell so the khata (stored in localStorage) opens offline.
   Pages: network-first, fall back to cache. Build assets: cache-first (they are content-hashed).
   /api/* is never cached — speech and AI need the network, typed entries work with local rules. */
const VERSION = "uv-v2";
const SHELL = ["/", "/app", "/app/dashboard", "/app/customers", "/app/settings", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/kirana-street.webp"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const assets = new Set();
    for (const url of SHELL) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        await cache.put(url, res.clone());
        if ((res.headers.get("content-type") || "").includes("text/html")) {
          const html = await res.text();
          for (const m of html.matchAll(/\/_next\/static\/[^"'\s)]+/g)) assets.add(m[0]);
        }
      } catch { /* offline during install: skip */ }
    }
    await Promise.all([...assets].map((a) => cache.add(a).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/_next/image")) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
      return res;
    })());
    return;
  }

  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === "basic") (await caches.open(VERSION)).put(req, res.clone());
      return res;
    } catch {
      const hit = await caches.match(req, { ignoreSearch: req.mode === "navigate" });
      if (hit) return hit;
      if (req.mode === "navigate") return (await caches.match("/app")) || Response.error();
      return Response.error();
    }
  })());
});
