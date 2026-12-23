/**
 * The Nexus core's renderer, made once and kept (opening Nexus used to start a
 * worker and compile its shader every time, which is what made it slow and
 * uneven). It is prepared while the app is idle, moved into the dialog when
 * Nexus opens, and drawn only while it is awake.
 */
import { reducedMotion } from "../motion";
import { scene, type Signal } from "./orbScene";

export interface OrbEngine {
  /** Holds the two canvases; moved into the open dialog. */
  host: HTMLDivElement;
  /** True once the first frame, shader included, has been drawn. */
  painted(): boolean;
  /** Calls back once painted (at once if it already is). Returns a cancel. */
  whenPainted(fn: () => void): () => void;
  update(signal: Signal): void;
}

let engine: OrbEngine | undefined;

export function orbEngine(): OrbEngine {
  return engine ??= start();
}

/** Prepares the renderer once the app has settled, so the first opening is instant too. */
export function warmOrb(): () => void {
  let idle = 0;
  // Idle callbacks can run between animation frames. Avoid starting the
  // worker and compiling the glow shader while the doors are travelling.
  function prepare() {
    idle = 0;
    if (engine) return;
    if (document.hidden) {
      document.addEventListener("visibilitychange", schedule, { once: true });
    } else if (document.documentElement.dataset.arriving) {
      timer = window.setTimeout(schedule, 250);
    } else {
      orbEngine();
    }
  }
  function schedule() {
    if (typeof requestIdleCallback === "undefined") prepare();
    else idle = requestIdleCallback(prepare, { timeout: 4000 });
  }
  let timer = window.setTimeout(schedule, 1500);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
    if (idle) cancelIdleCallback(idle);
  };
}

/** After the graphics chip is reset, how long to let it settle, and how often to try before leaving the glow off. */
const RESTART_MS = 1000;
const MAX_RESTARTS = 3;

function start(): OrbEngine {
  const host = document.createElement("div");
  host.className = "nx-surface";
  const size = Math.min(720, Math.ceil(Math.min(650, innerWidth * 0.91) * Math.min(devicePixelRatio, 1.5)));
  let signal: Signal = { phase: "Ready", calm: true, run: 0, level: 0, data: new Uint8Array(128) };
  let worker: Worker | undefined;
  let local: ReturnType<typeof scene> | undefined;
  let painted = false;
  const waiting = new Set<() => void>();

  function reveal() {
    if (painted) return;
    painted = true;
    waiting.forEach((fn) => fn());
    waiting.clear();
  }
  function canvases() {
    const surface = document.createElement("canvas"), glow = document.createElement("canvas");
    surface.width = surface.height = size;
    glow.width = glow.height = Math.min(320, size);
    glow.className = "nx-bloom";
    host.replaceChildren(surface, glow);
    return { surface, glow };
  }
  // The SVG core remains usable even if neither renderer starts.
  function fallback() {
    if (local) return;
    worker?.terminate();
    worker = undefined;
    const { surface, glow } = canvases();
    try { local = scene(surface, glow, signal); } catch { host.replaceChildren(); }
    reveal();
  }
  let restarts = 0;
  function launch() {
    if (typeof Worker === "undefined" || !HTMLCanvasElement.prototype.transferControlToOffscreen) fallback();
    else {
      worker = new Worker(new URL("./bloomRenderer.ts", import.meta.url), { type: "module" });
      worker.onerror = fallback;
      worker.onmessage = ({ data }) => {
        if (data === "painted") reveal();
        // The globe goes on without its glow until the new renderer takes over.
        if (data === "lost" && restarts++ < MAX_RESTARTS) setTimeout(() => { worker?.terminate(); attempt(); }, RESTART_MS);
      };
      const pair = canvases();
      const surface = pair.surface.transferControlToOffscreen(), glow = pair.glow.transferControlToOffscreen();
      worker.postMessage({ surface, glow, signal }, [surface, glow]);
    }
  }
  function attempt() { try { launch(); } catch { fallback(); } }
  attempt();

  return {
    host,
    painted: () => painted,
    whenPainted(fn) {
      if (painted) fn(); else waiting.add(fn);
      return () => { waiting.delete(fn); };
    },
    update(next) {
      // Keep listening and speaking reactive. Rest the canvas between requests.
      if (next.phase === "Ready" && document.documentElement.dataset.graphics === "Performance") {
        next = { ...next, calm: true };
      }
      signal = next;
      worker?.postMessage(next);
      local?.update(next);
    },
  };
}

/** Whether Nexus can open straight onto its core, with nothing to wait for. */
export const orbReady = () => reducedMotion() || !!engine?.painted();
