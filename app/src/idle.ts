/**
 * Work done ahead of time, once the app has settled: one job at a time, each in
 * a quiet moment, so preparing one screen never holds up the one being used.
 */
const START_MS = 4000;
/** A busy or hidden page still gets on with it, so every module is saved for offline use soon after opening. */
const LATEST_MS = 1500;
/** Browsers without requestIdleCallback (older iPhones) get a pause between jobs instead. */
const PAUSE_MS = 200;
const DOORS_MS = 250;

const jobs: (() => unknown)[] = [];
let running = false;

const quiet = () => new Promise<void>((done) => {
  if (typeof requestIdleCallback === "undefined") setTimeout(done, PAUSE_MS);
  else requestIdleCallback(() => done(), { timeout: LATEST_MS });
});
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function run() {
  if (running) return;
  running = true;
  while (jobs.length) {
    await quiet();
    // Not while the doors between modules are moving.
    if (document.documentElement.dataset.arriving) { await pause(DOORS_MS); continue; }
    // A job that fails is only done later than it could have been.
    try { await jobs.shift()?.(); } catch { /* the screen loads it when it is opened */ }
  }
  running = false;
}

/** Queues jobs for when the app has been open a few seconds. Returns a cancel for those not started. */
export function prepare(...list: (() => unknown)[]): () => void {
  const timer = setTimeout(() => { jobs.push(...list); void run(); }, START_MS);
  return () => {
    clearTimeout(timer);
    for (const job of list) { const at = jobs.indexOf(job); if (at >= 0) jobs.splice(at, 1); }
  };
}
