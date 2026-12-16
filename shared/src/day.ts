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
export function dayKey(at: number, timeZone: string = HOME_TIME_ZONE): string {
  const parts = formatter(timeZone).formatToParts(new Date(at));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
