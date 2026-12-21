// Entelechy service worker: makes the app open offline (R4/R7).
// - /api/ and /version.json are never cached: sync must reach the server or
//   fail, and the version check must see the newest build.
// - Page loads try the network first, then fall back to the last saved copy.
// - Other files (scripts, styles, icons; their names change with each build)
//   are served from the cache and refreshed in the background.
const CACHE = "entelechy-app-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/manifest.webmanifest", "/icon-180.png?v=2", "/icon-192.png?v=2", "/icon-512.png?v=2", "/logo.svg", "/favicon.svg?v=2", "/favicon.ico?v=2"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname === "/version.json") return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          // Keep only a good page as the offline copy, never an error page.
          if (res.ok) caches.open(CACHE).then((c) => c.put("/", copy));
          return res;
        })
        .catch(() => caches.match("/")),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached ?? Response.error());
      return cached ?? fresh;
    }),
  );
});
