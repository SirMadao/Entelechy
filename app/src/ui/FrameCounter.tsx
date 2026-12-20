import { useEffect, useRef, useSyncExternalStore } from "react";
import "./FrameCounter.css";

/*
 * A diagnostic frame-rate counter, off by default and kept per device.
 * It shows frames per second, the slowest frame in the last 5 seconds, and how
 * often the page's own code blocked for over 50 ms (long tasks). A low frame
 * rate with no long tasks means Windows, Edge or the graphics card is holding
 * frames back; long tasks mean the app's own code is.
 */
const KEY = "entelechy.fps";
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) === "on"; } catch { return false; } };
let on = read();

export function setFrameCounter(next: boolean) {
  on = next;
  try { localStorage.setItem(KEY, next ? "on" : "off"); } catch { /* keep for this visit */ }
  listeners.forEach((l) => l());
}

export function useFrameCounterSetting(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => on);
}

export function FrameCounter() {
  const shown = useFrameCounterSetting();
  return shown ? <Meter /> : null;
}

function Meter() {
  const out = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = out.current!;
    const label = document.createTextNode("… FPS");
    el.replaceChildren(label);
    let frame = 0, last = performance.now(), count = 0, windowStart = last;
    const gaps: { at: number; ms: number }[] = [];
    const longs: { at: number; ms: number }[] = [];
    let observer: PerformanceObserver | undefined;
    try {
      observer = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) longs.push({ at: e.startTime + e.duration, ms: e.duration });
      });
      observer.observe({ type: "longtask" });
    } catch { /* not supported: long tasks stay at 0 */ }
    const tick = (t: number) => {
      frame = requestAnimationFrame(tick);
      gaps.push({ at: t, ms: t - last });
      last = t;
      count++;
      if (t - windowStart < 1000) return;
      const fps = Math.round((count * 1000) / (t - windowStart));
      count = 0;
      windowStart = t;
      while (gaps.length && gaps[0]!.at < t - 5000) gaps.shift();
      while (longs.length && longs[0]!.at < t - 5000) longs.shift();
      const worst = Math.round(gaps.reduce((max,g)=>Math.max(max,g.ms),0));
      const blocked = Math.round(longs.reduce((s, l) => s + l.ms, 0));
      const level = fps >= 50 ? "good" : fps >= 30 ? "ok" : "bad";
      if (level !== el.dataset.level) el.dataset.level = level;
      label.data = `${fps} FPS · slowest ${worst} ms · blocked ${longs.length}× ${blocked} ms`;
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); };
  }, []);
  return <div className="frame-counter" ref={out} role="status" aria-label="Frame rate">… FPS</div>;
}
