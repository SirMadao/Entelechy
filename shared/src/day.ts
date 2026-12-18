/**
 * Days are worked out in Dan's time zone. Times are always stored as exact
 * moments (milliseconds since 1970, UTC); a "day" is only ever derived.
 * Temporal is not used because Safari does not ship it yet (R4b).
 */
export const HOME_TIME_ZONE = "Europe/London";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** The calendar date ("2027-03-28") of an instant in the given time zone. */
const dayKeys = new Map<string, Map<number, string>>();
export function dayKey(at: number, timeZone: string = HOME_TIME_ZONE): string {
  // Every time zone offset is a whole number of quarter hours, so the date is the
  // same across a quarter hour. Cache it: Intl formatting is slow and totals call this a lot.
  const slot = Math.floor(at / 900_000);
  let cache = dayKeys.get(timeZone);
  if (!cache) dayKeys.set(timeZone, (cache = new Map()));
  let key = cache.get(slot);
  if (key === undefined) {
    const parts = formatter(timeZone).formatToParts(new Date(slot * 900_000));
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    key = `${get("year")}-${get("month")}-${get("day")}`;
    if (cache.size > 50_000) cache.clear();
    cache.set(slot, key);
  }
  return key;
}
