import { useLayoutEffect, useSyncExternalStore } from "react";

/** Lets a screen inside a module name the page (a book's title), in place of the module's own name. */
let title: string | null = null;
const listeners = new Set<() => void>();
const set = (next: string | null) => { title = next; for (const l of listeners) l(); };

export const usePageTitle = (): string | null => useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l); }, () => title);
export function useNamePage(name: string | null): void {
  useLayoutEffect(() => { set(name); return () => set(null); }, [name]);
}
