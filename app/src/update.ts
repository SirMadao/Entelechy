/**
 * Keeps the app on the newest version (review 006, M1).
 *
 * A home-screen app on the iPhone can keep the same code running for days, so
 * it would never learn about new kinds of record. This checks version.json
 * when the app comes back into view and every 10 minutes. A new version is
 * loaded straight away when the app comes back into view (before Dan starts
 * typing), or as soon as it is hidden. Everything Dan saved is on the device;
 * something half typed is not, so a reload waits until he moves on from it.
 */
const CHECK_EVERY_MS = 10 * 60_000;

async function newerExists(): Promise<boolean> {
  try {
    const res = await fetch("/version.json", { cache: "no-store" });
    if (!res.ok) return false;
    const { build } = (await res.json()) as { build?: unknown };
    return typeof build === "string" && build !== __BUILD_ID__;
  } catch {
    return false; // offline: try again later
  }
}

const RELOADED = "entelechy.reloadedFrom";

/**
 * Loads a module's file. After an update the server no longer has the file an
 * open copy of the app asks for, so a failure reloads once to get the new version.
 */
export async function loadModule<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (err) {
    if (!navigator.onLine || sessionStorage.getItem(RELOADED) === __BUILD_ID__) throw err;
    sessionStorage.setItem(RELOADED, __BUILD_ID__);
    location.reload();
    return new Promise<T>(() => undefined); // the page is on its way out
  }
}

/** Files of earlier versions pile up in the offline copy. The first run of a new version clears the ones it isn't using. */
const BUILD = "entelechy.build";
const TIDY_AFTER_MS = 20_000;
async function tidyOldFiles(): Promise<void> {
  if (localStorage.getItem(BUILD) === __BUILD_ID__ || !navigator.onLine) return;
  const inUse = new Set(performance.getEntriesByType("resource").map((e) => e.name));
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) {
      if (new URL(req.url).pathname.startsWith("/assets/") && !inUse.has(req.url)) await cache.delete(req);
    }
  }
  localStorage.setItem(BUILD, __BUILD_ID__);
}

export function keepUpToDate(): void {
  setTimeout(() => void tidyOldFiles().catch(() => undefined), TIDY_AFTER_MS);
  let typed = false;
  document.addEventListener("input", () => { typed = true; });
  window.addEventListener("hashchange", () => { typed = false; });
  /** Something a reload would lose: an open form, a guided stretch, or typing on this screen. */
  const busy = () => typed || !!document.querySelector("dialog[open], .ath-player");
  let outdated = false;
  const check = async () => {
    if (await newerExists()) outdated = true;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (outdated && !busy()) location.reload();
      return;
    }
    void check().then(() => { if (outdated && !busy()) location.reload(); });
  });
  setInterval(() => void check(), CHECK_EVERY_MS);
}
