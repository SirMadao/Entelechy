import { addDays, londonInstant, parseClock } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";

const pad = (n: number) => String(n).padStart(2, "0");

/** 1:05:09 style, for the live timer. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "1h 05m" or "25m", for totals (the V1 design's style). Whole minutes, rounded down. */
export function duration(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${pad(m % 60)}m` : `${m}m`;
}

/** "17:42" in London time. */
export function timeOfDay(at: number): string {
  return british(at, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
}

/**
 * When Dan says he stopped a session, as an instant inside it: "00:30" for a
 * session that began at 22:00 is the next day. Null if the time is not in the session.
 */
export function stoppedAt(began: number, ended: number, hhmm: string): number | null {
  const minutes = /^\d{1,2}:\d{2}$/.test(hhmm.trim()) ? parseClock(hhmm) : null;
  if (minutes === null) return null;
  // To the minute: a session that began at 22:00:40 may be cut at 22:01 but not 22:00.
  for (let day = dayKey(began); day <= dayKey(ended); day = addDays(day, 1)) {
    const at = londonInstant(day, minutes);
    if (at >= began && at <= ended) return at;
  }
  return null;
}

const formats = new Map<string, Intl.DateTimeFormat>();

/** A date in British words. Making a formatter is slow and a list needs the same one
 *  for every row, so each is made once: Odyssey spent half its opening time on them. */
export function british(at: number | Date, options: Intl.DateTimeFormatOptions): string {
  if (Number.isNaN(+at)) return "Invalid Date"; // as toLocaleDateString says it; format() throws
  const key = JSON.stringify(options);
  let f = formats.get(key);
  if (!f) formats.set(key, f = new Intl.DateTimeFormat("en-GB", options));
  return f.format(at);
}
