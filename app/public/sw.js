// Entelechy service worker: makes the app open offline (R4/R7).
// - /api/ and /version.json are never cached: sync must reach the server or
//   fail, and the version check must see the newest build.
// - Page loads try the network first, then fall back to the last saved copy.
// - The page's own scripts and styles are saved on install, so one visit is
//   enough to open offline.
// - Other files (scripts, styles, icons; their names change with each build)
//   are served from the cache and refreshed in the background.
const CACHE = "entelechy-app-v4";
// What the focus timer's notifications should say, kept by the app (app/src/alerts.ts).
const ALERTS = "entelechy-alerts";
// Lines Nexus has already spoken, kept by the app (app/src/nexus/paidVoice.ts).
const VOICE = "entelechy-voice";

/** Saves the page and the scripts and styles it names. */
async function savePage(cache) {
  const res = await fetch("/", { cache: "no-store" });
  if (!res.ok) throw new Error(`page ${res.status}`);
  const files = [...(await res.clone().text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll(files);
  await cache.put("/", res);
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all([savePage(c), c.addAll(["/manifest.webmanifest", "/icon-180.png?v=2", "/icon-192.png?v=2", "/icon-512.png?v=2", "/logo.svg", "/favicon.svg?v=2", "/favicon.ico?v=2"])])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![CACHE, ALERTS, VOICE].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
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
        // A file from an older build is gone; the server answers with the page instead. Never keep or run that.
        if (url.pathname.startsWith("/assets/") && res.headers.get("content-type")?.includes("text/html")) return new Response("Not found", { status: 404 });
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

// The server's push is only a wake-up with nothing in it (D-075). The words come
// from this device: the newest alert that is due. iPhones require every push to
// show something, so there is always a notification.
self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let due;
    try {
      const saved = await (await caches.open(ALERTS)).match("/alerts");
      const list = saved ? await saved.json() : [];
      due = list.filter((a) => a.at <= Date.now() + 15_000).pop();
    } catch { /* fall back to the plain wording */ }
    const { title, body, tag, silent } = due ?? { title: "Focus timer", body: "Open Sanctuary to see your session.", tag: "focus", silent: false };
    await self.registration.showNotification(title, { body, tag, silent, icon: "/icon-192.png?v=2" });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!open) return self.clients.openWindow("/#/sanctuary");
    await open.focus();
    open.postMessage({ type: "open-sanctuary" });
  })());
});
