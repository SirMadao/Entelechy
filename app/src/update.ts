/**
 * Keeps the app on the newest version (review 006, M1).
 *
 * A home-screen app on the iPhone can keep the same code running for days, so
 * it would never learn about new kinds of record. This checks version.json
 * when the app comes back into view and every 10 minutes. A new version is
 * loaded straight away when the app comes back into view (before Dan starts
 * typing), or as soon as it is hidden. Everything Dan made is already saved
 * on the device, so reloading loses nothing.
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

export function keepUpToDate(): void {
  let outdated = false;
  const check = async () => {
    if (await newerExists()) outdated = true;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (outdated) location.reload();
      return;
    }
    void check().then(() => { if (outdated) location.reload(); });
  });
  setInterval(() => void check(), CHECK_EVERY_MS);
}
