import { useSyncExternalStore } from "react";

export const presets = ["Performance", "Balanced", "Cinematic"] as const;
type Preset = typeof presets[number];
const key = "entelechy.graphics";
const listeners = new Set<() => void>();
function read(): Preset {
  try {
    const saved = localStorage.getItem(key);
    return presets.find(mode => mode === saved) ?? "Balanced";
  }
  catch { return "Balanced"; }
}
let current = read();
function apply(mode: Preset) {
  current = mode;
  document.documentElement.dataset.graphics = mode;
  listeners.forEach(listener => listener());
}
apply(current);
window.addEventListener("storage", event => {
  if (event.key === key || event.key === null) apply(read());
});
export function setGraphics(mode: Preset) {
  try { localStorage.setItem(key, mode); } catch { /* Session only. */ }
  apply(mode);
}
export function useGraphics() {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => current);
}
