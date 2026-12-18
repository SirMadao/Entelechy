/**
 * Whether the app's animations run. Windows turns on "reduce motion" for the
 * browser whenever Settings › Accessibility › Visual effects › Animation effects
 * is off (Energy Saver and some performance presets switch it off too), which
 * used to stop every ring, glint and transition with no way back in the app.
 *
 * "full" (the default) keeps effects running whatever the system says.
 * "system" follows the operating system's Reduce Motion setting.
 * CSS reads `<html data-motion="reduced">`; scripts call reducedMotion().
 */
import { useSyncExternalStore } from "react";

export type MotionChoice = "full" | "system" | "reduced";
const KEY = "entelechy.motion";
const media = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const listeners = new Set<() => void>();

function stored(): MotionChoice {
  try { const value=localStorage.getItem(KEY); return value==="reduced" || value==="system" ? value : "full"; } catch { return "full"; }
}

let choice: MotionChoice = stored();

/** True when animations should be skipped right now. */
export function reducedMotion(): boolean {
  return choice === "reduced" || choice === "system" && !!media?.matches;
}

/** True when the operating system asks for reduced motion, whatever the app choice. */
export function systemReducesMotion(): boolean {
  return !!media?.matches;
}

function apply() {
  const root = typeof document === "undefined" ? null : document.documentElement;
  if (root) {
    if (reducedMotion()) root.dataset.motion = "reduced";
    else delete root.dataset.motion;
  }
  listeners.forEach((l) => l());
}

export function setMotion(next: MotionChoice) {
  choice = next;
  try { localStorage.setItem(KEY, next); } catch { /* private mode: keep it for this visit */ }
  apply();
}

/** Subscribe to changes of either the app choice or the system setting. */
export function onMotionChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useMotion(): { choice: MotionChoice; reduced: boolean; system: boolean } {
  const key = useSyncExternalStore(onMotionChange, () => `${choice}|${reducedMotion()}|${systemReducesMotion()}`);
  const [c, r, s] = key.split("|");
  return { choice: c as MotionChoice, reduced: r === "true", system: s === "true" };
}

media?.addEventListener("change", apply);
addEventListener?.("storage", (e) => { if (e.key === KEY) { choice = stored(); apply(); } });
apply();
