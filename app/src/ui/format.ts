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
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(at);
}

/** Turns "17:42" on the same London day as `near` into an instant. */
export function atTimeOnDayOf(near: number, hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  if (h > 23 || min > 59) return null;
  // Find the offset of London from UTC at `near`, then build the instant.
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(near);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const londonAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  const offset = londonAsUtc - Math.floor(near / 60_000) * 60_000;
  return Date.UTC(get("year"), get("month") - 1, get("day"), h, min) - offset;
}
