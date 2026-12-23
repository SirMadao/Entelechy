import { SCOPE, SHEETS_SCOPE } from "../src/google";

/** A pretend Google: records calls and answers like the real APIs. */
export function fakeGoogle() {
  const calls: { url: string; method: string; body: string }[] = [];
  type Ev = { id: string; summary: string; status?: string; start: { dateTime: string }; end: { dateTime: string } };
  const events = new Map<string, Ev>();
  /** Deleted events: Google keeps their IDs as cancelled, so adding one again answers 409. */
  const gone = new Map<string, Ev>();
  let refreshOk = true;
  let calendarApiOff = false;
  let down = false;
  let made = false;
  /** Event IDs Google refuses to add, as it might for one bad event. */
  const refuse = new Set<string>();
  let refreshError: string | null = null;
  let scope = `${SCOPE} ${SHEETS_SCOPE}`;
  /** One spreadsheet, tab name to raw cells. Writes parse ISO dates into serial numbers, as Google does. */
  const sheet = { id: "sheet-id-0123456789abcdef", tabs: {} as Record<string, unknown[][]>, down: false };
  const f = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? "GET";
    const body = init.body ? String(init.body) : "";
    calls.push({ url, method, body });
    const ok = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    if (url === "https://oauth2.googleapis.com/token") {
      const p = new URLSearchParams(body);
      if (p.get("grant_type") === "authorization_code") return ok({ access_token: "a1", refresh_token: "fake-refresh-token", expires_in: 3600, scope });
      if (refreshError) return ok({ error: refreshError }, 401);
      return refreshOk ? ok({ access_token: "a2", expires_in: 3600 }) : ok({ error: "invalid_grant" }, 400);
    }
    if (url.startsWith("https://oauth2.googleapis.com/revoke")) return ok({});
    if (url.startsWith("https://sheets.googleapis.com/v4/spreadsheets/")) {
      const u = new URL(url);
      if (!u.pathname.includes(sheet.id)) return ok({ error: { code: 404, message: "Requested entity was not found." } }, 404);
      if (method === "POST") {
        if (sheet.down) return ok({ error: { code: 503, message: "Backend Error" } }, 503);
        for (const { range, values } of JSON.parse(body).data as { range: string; values: unknown[][] }[]) {
          const [, tab, col, line] = /^'(.+)'!([A-Z])(\d+)$/.exec(range)!;
          const v = values[0]![0];
          sheet.tabs[tab!.replace(/''/g, "'")]![Number(line) - 1]![col!.charCodeAt(0) - 65] =
            typeof v === "string" && /^\d{4}-/.test(v) ? Date.parse(v) / 86_400_000 + 25569 : v;
        }
        return ok({});
      }
      if (u.pathname.endsWith("/values:batchGet"))
        return ok({ valueRanges: u.searchParams.getAll("ranges").map((r) => ({ range: r, values: sheet.tabs[/^'(.+)'!/.exec(r)![1]!.replace(/''/g, "'")] })) });
      return ok({ properties: { title: "Revision" }, sheets: Object.keys(sheet.tabs).map((title) => ({ properties: { title, sheetType: "GRID" } })) });
    }
    if (down && url.startsWith("https://www.googleapis.com/")) return ok({ error: { code: 503, message: "Backend Error" } }, 503);
    if (url.endsWith("/calendars/primary")) return ok({ id: "dan@example.com" });
    if (url.includes("/users/me/calendarList")) return calendarApiOff ? ok({ error: { code: 403, message: "Google Calendar API has not been used in project 1 before or it is disabled.", errors: [{ reason: "accessNotConfigured" }] } }, 403)
      : ok({ items: [{ id: "dan@example.com", primary: true, selected: true }, { id: "college", selected: true }, { id: "holidays", selected: false }, ...(made ? [{ id: "ent-cal", summary: "Entelechy", selected: true }] : [])] });
    if (url.endsWith("/calendars") && method === "POST") { made = true; return ok({ id: "ent-cal" }); }
    if (url.endsWith("/calendars/ent-cal")) return ok({ id: "ent-cal" });
    const m = url.match(/\/calendars\/([^/]+)\/events(?:\/([^?]+))?/);
    if (m && method === "POST") {
      const e = JSON.parse(body);
      if (refuse.has(e.id)) return ok({ error: { code: 400, message: "Invalid start time." } }, 400);
      if (events.has(e.id) || gone.has(e.id)) return ok({ error: "duplicate" }, 409);
      events.set(e.id, { ...e, cal: m[1] });
      return ok(e);
    }
    if (m && method === "PATCH") {
      const id = decodeURIComponent(m[2]!);
      const patch = JSON.parse(body);
      const e = events.get(id) ?? gone.get(id);
      if (!e) return ok({}, 404);
      Object.assign(e, patch);
      if (gone.has(id) && patch.status === "confirmed") { gone.delete(id); events.set(id, e); }
      return ok(e);
    }
    if (m && method === "DELETE") {
      const id = decodeURIComponent(m[2]!);
      const e = events.get(id);
      if (!e) return ok({}, gone.has(id) ? 410 : 404);
      events.delete(id);
      gone.set(id, e);
      return new Response(null, { status: 204 });
    }
    if (m && method === "GET") {
      const cal = decodeURIComponent(m[1]!);
      const items = [...events.values()].filter((e) => (e as unknown as { cal: string }).cal === cal);
      if (cal === "primary") items.push({ id: "abc", summary: "Dentist", start: { dateTime: "2027-01-10T15:00:00Z" }, end: { dateTime: "2027-01-10T16:00:00Z" } });
      if (cal === "college") items.push({ id: "p1", summary: "Proof by induction", start: { dateTime: "2027-01-10T09:00:00Z" }, end: { dateTime: "2027-01-10T10:35:00Z" } });
      if (cal === "holidays") items.push({ id: "h1", summary: "Hidden", start: { dateTime: "2027-01-10T09:00:00Z" }, end: { dateTime: "2027-01-10T10:00:00Z" } });
      return ok({ items });
    }
    return ok({ error: "unexpected " + url }, 500);
  }) as typeof fetch;
  return { f, sheet, setScope: (s: string) => { scope = s; }, calls, events, gone, failRefresh: () => { refreshOk = false; }, turnApiOff: () => { calendarApiOff = true; }, setDown: (v: boolean) => { down = v; }, refuse, setRefreshError: (e: string | null) => { refreshError = e; } };
}
