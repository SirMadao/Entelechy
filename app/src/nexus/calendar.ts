/**
 * Dan's Google events for today and the next three days, for the answers
 * Nexus works out on the device (D-066). Kept in memory only.
 *
 * Asking also readies the Worker's own copy, so opening Nexus calls this
 * before Dan has finished speaking.
 */
import { dayKey } from "../../../shared/src/day";
import type { Calendar, CalendarItem } from "../../../shared/src/nexus";

/** Younger than this is used as it is. */
const FRESH_MS = 60_000;
/** Younger than this is used at once while a newer copy is fetched. */
const USABLE_MS = 10 * 60_000;
/** Nexus should not keep Dan waiting on Google. */
const TIMEOUT_MS = 4000;

let kept: { at: number; events: readonly CalendarItem[] | null } | null = null;
let loading: Promise<Calendar> | null = null;

function load(): Promise<Calendar> {
  loading ??= (async (): Promise<Calendar> => {
    try {
      const res = await fetch("/api/nexus/calendar", { credentials: "same-origin", signal: AbortSignal.timeout(TIMEOUT_MS) });
      const data = res.ok ? ((await res.json()) as { events?: unknown }) : null;
      if (!data || !(data.events === null || Array.isArray(data.events))) return "failed";
      kept = { at: Date.now(), events: data.events as readonly CalendarItem[] | null };
      return kept.events;
    } catch {
      return "failed";
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/** The events, straight from memory when they are recent enough. */
export async function calendarNow(): Promise<Calendar> {
  const now = Date.now();
  if (!kept || dayKey(kept.at) !== dayKey(now) || now - kept.at > USABLE_MS) return load();
  if (now - kept.at > FRESH_MS) void load();
  return kept.events;
}

/** Fetches a new copy in the background if the last is not fresh. */
export function readyCalendar(): void {
  if (!kept || Date.now() - kept.at > FRESH_MS) void load();
}
