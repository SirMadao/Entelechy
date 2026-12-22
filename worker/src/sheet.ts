/**
 * Keeps Dan's revision Sheet and Academy's ticks in step (D-064). The rules
 * are in shared/src/academy/sheet-sync.ts; this file does the reading and writing.
 *
 * A pass runs after a device pushes revision ticks, about once a minute while
 * a device is open and syncing, and when Academy asks. A pass writes only the
 * "Last Reviewed" and "# of Reviews" cells of topic rows. Dan's own edits in the
 * Sheet view (D-069) also reach "Difficulty" and "Notes". Nothing else is written.
 */
import { parseEdit, planSync, readTab, SHEET_DEVICE, type CellWrite, type SheetEdit, type SheetFields, type SheetState, type SyncRow, type SyncTick } from "../../shared/src/academy/sheet-sync";
import { foldTicks } from "../../shared/src/academy/revision";
import { dayKey } from "../../shared/src/day";
import { newId } from "../../shared/src/ids";
import { validateRecord, type EntRecord } from "../../shared/src/records";
import { call, configured, GoogleError, googleProblem, SHEETS_SCOPE, type GoogleEnv } from "./google";

const API = "https://sheets.googleapis.com/v4/spreadsheets";
/** Devices sync every minute; two open at once should not double the reading. */
export const EVERY_MS = 45_000;
const BUSY_MS = 60_000;

interface SheetRow { spreadsheet_id: string; title: string; linked_at: number; state: string; last_ok: number | null; problem: string | null; skipped: string }

export interface SheetStatus {
  configured: boolean;
  connected: boolean;
  /** Google has allowed Entelechy to use Sheets. */
  allowed: boolean;
  sheet: { title: string; url: string; lastOk: number | null; problem: string | null; skipped: string[] } | null;
}
export interface SheetResult { ran: boolean; ticked: number; removed: number; written: number }

const linked = (env: GoogleEnv) => env.DB.prepare("SELECT * FROM google_sheet WHERE id = 1").first<SheetRow>();
const signIn = (env: GoogleEnv) => env.DB.prepare("SELECT scopes FROM google_auth WHERE id = 1").first<{ scopes: string | null }>();
const allows = (auth: { scopes: string | null } | null) => !!auth?.scopes?.split(" ").includes(SHEETS_SCOPE);

export async function sheetStatus(env: GoogleEnv): Promise<SheetStatus> {
  const [row, auth] = await Promise.all([linked(env), signIn(env)]);
  return {
    configured: configured(env), connected: !!auth, allowed: allows(auth),
    sheet: row && {
      title: row.title, url: `https://docs.google.com/spreadsheets/d/${row.spreadsheet_id}/edit`,
      lastOk: row.last_ok, problem: row.problem, skipped: JSON.parse(row.skipped) as string[],
    },
  };
}

async function get<T>(env: GoogleEnv, now: number, f: typeof fetch, path: string): Promise<T> {
  const res = await call(env, now, f, `${API}/${path}`);
  if (res.status === 404) throw new GoogleError(404, "Google can't find that Sheet with this Google account. Check the link.");
  if (!res.ok) throw await googleProblem(res, "Sheets");
  return (await res.json()) as T;
}

const quoted = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

async function readSheet(env: GoogleEnv, now: number, f: typeof fetch, id: string): Promise<{ title: string; rows: SyncRow[]; tabs: number }> {
  const meta = await get<{ properties: { title: string }; sheets?: { properties: { title: string; sheetType?: string } }[] }>(
    env, now, f, `${id}?${new URLSearchParams({ fields: "properties.title,sheets.properties(title,sheetType)" })}`);
  const tabs = (meta.sheets ?? []).filter((s) => (s.properties.sheetType ?? "GRID") === "GRID").map((s) => s.properties.title);
  // FORMULA leaves formulas as text, so one is never overwritten; dates arrive as numbers whatever the Sheet's locale.
  const q = new URLSearchParams({ valueRenderOption: "FORMULA", majorDimension: "ROWS" });
  for (const t of tabs) q.append("ranges", `${quoted(t)}!A:Z`);
  const data = tabs.length ? await get<{ valueRanges?: { values?: unknown[][] }[] }>(env, now, f, `${id}/values:batchGet?${q}`) : {};
  const read = tabs.map((t, i) => readTab(t, data.valueRanges?.[i]?.values ?? [])).filter((r) => r !== null);
  return { title: meta.properties.title, rows: read.flat(), tabs: read.length };
}

async function send(env: GoogleEnv, now: number, f: typeof fetch, id: string, valueInputOption: "RAW" | "USER_ENTERED", data: { range: string; values: unknown[][] }[]): Promise<void> {
  if (!data.length) return;
  const res = await call(env, now, f, `${API}/${id}/values:batchUpdate`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ valueInputOption, data }),
  });
  if (!res.ok) throw await googleProblem(res, "Sheets");
}

async function writeCells(env: GoogleEnv, now: number, f: typeof fetch, id: string, writes: CellWrite[]): Promise<void> {
  const data = writes.flatMap((w) => [
    // An ISO date typed in is read as a date in every locale, and the cell keeps its own format.
    { range: `${quoted(w.tab)}!${w.dateCol}${w.line}`, values: [[w.date ?? ""]] },
    ...(w.countCol && w.count !== null ? [{ range: `${quoted(w.tab)}!${w.countCol}${w.line}`, values: [[w.count]] }] : []),
  ]);
  await send(env, now, f, id, "USER_ENTERED", data);
}

/** Writes Dan's edit if the row still says what he saw, and brings `rows` up to date with it. */
async function applyEdit(env: GoogleEnv, now: number, f: typeof fetch, id: string, rows: SyncRow[], edit: SheetEdit): Promise<void> {
  const row = rows.find((r) => r.key === edit.key);
  if (!row) throw new GoogleError(412, "That row is no longer in the Sheet.");
  const cols: Record<keyof SheetFields, string | null> = { date: row.dateCol, count: row.countCol, difficulty: row.difficultyCol, notes: row.notesCol };
  const fields = Object.keys(edit.change) as (keyof SheetFields)[];
  for (const k of fields) {
    if (!cols[k] || row[k] === "other" || row[k] === null && k === "count") throw new GoogleError(422, "That cell holds a formula or something else Entelechy won't overwrite. Change it in Google Sheets.");
    if (row[k] !== edit.seen[k]) throw new GoogleError(412, "That cell was changed in the Sheet a moment ago, so your edit was not saved. The latest is shown now.");
  }
  const cell = (k: keyof SheetFields) => ({ range: `${quoted(row.tab)}!${cols[k]}${row.line}`, values: [[edit.change[k] ?? ""]] });
  await send(env, now, f, id, "USER_ENTERED", fields.filter((k) => k !== "notes").map(cell));
  // RAW keeps a note such as "1/2" as typed, rather than turning it into a date.
  await send(env, now, f, id, "RAW", fields.filter((k) => k === "notes").map(cell));
  Object.assign(row, edit.change);
}

async function loadTicks(db: D1Database): Promise<SyncTick[]> {
  const { results } = await db
    .prepare("SELECT id, kind, ref, device_id, created_at, body FROM records WHERE kind IN ('revision.tick', 'revision.delete')")
    .all<{ id: string; kind: string; ref: string; device_id: string; created_at: number; body: string }>();
  const records = results.map((r) => ({ id: r.id, kind: r.kind, ref: r.ref, deviceId: r.device_id, createdAt: r.created_at, body: JSON.parse(r.body) }) as EntRecord);
  const made = new Map(records.filter((r) => r.kind === "revision.tick").map((r) => [r.ref, r]));
  return foldTicks(records).map((t) => {
    const r = made.get(t.id)!;
    return { ...t, fromSheet: r.deviceId === SHEET_DEVICE, createdAt: r.createdAt, createdDay: dayKey(r.createdAt) };
  });
}

/** Adds records as if a device had pushed them, in one statement; every device then pulls them. */
function insertRecords(db: D1Database, records: EntRecord[], now: number): D1PreparedStatement {
  for (const r of records) {
    const v = validateRecord(r);
    if (!v.ok) throw new Error(`Sheet sync made a bad ${r.kind} record: ${v.problem}`);
  }
  return db.prepare(
    `INSERT INTO records (id, kind, ref, device_id, created_at, body, received_at)
     SELECT value ->> 'id', value ->> 'kind', value ->> 'ref', value ->> 'deviceId', value ->> 'createdAt', value ->> 'text', ? FROM json_each(?)`,
  ).bind(now, JSON.stringify(records.map((r) => ({ ...r, body: undefined, text: JSON.stringify(r.body) }))));
}

/** One pass. `soon` skips the wait between passes. Does nothing when no Sheet is linked or a pass is already running. */
export async function syncSheet(env: GoogleEnv, now: number, f: typeof fetch = fetch, soon = false, edit?: SheetEdit, table?: (rows: SyncRow[]) => void): Promise<SheetResult> {
  const result: SheetResult = { ran: false, ticked: 0, removed: 0, written: 0 };
  if (!configured(env)) return result;
  const claim = await env.DB.prepare("UPDATE google_sheet SET started_at = ?, busy_until = ? WHERE id = 1 AND busy_until < ? AND started_at <= ?")
    .bind(now, now + BUSY_MS, now, soon ? now : now - EVERY_MS).run();
  if (!claim.meta.changes) return result;
  result.ran = true;
  try {
    const link = (await linked(env))!;
    if (!allows(await signIn(env))) throw new GoogleError(409, "Google needs you to sign in again and tick the Google Sheets box.");
    const { title, rows, tabs } = await readSheet(env, now, f, link.spreadsheet_id);
    if (!tabs) throw new GoogleError(422, "No subject tab was found: each needs its specification code (7357, 9FM0 or H446) at the top and Topic and Last Reviewed columns.");
    table?.(rows);
    if (edit) await applyEdit(env, now, f, link.spreadsheet_id, rows, edit);
    const cleared = edit?.change.date === null ? [edit.key] : [];
    const plan = planSync(rows, await loadTicks(env.DB), JSON.parse(link.state) as SheetState, { today: dayKey(now), linkedAt: link.linked_at, newId: () => newId(now), cleared });

    const record = (kind: string, ref: string, body: unknown) => ({ id: newId(now), kind, ref, deviceId: SHEET_DEVICE, createdAt: now, body }) as EntRecord;
    const records = [
      ...plan.add.map(({ id, ...body }) => record("revision.tick", id, body)),
      ...plan.remove.map((id) => record("revision.delete", id, {})),
    ];
    const save = (state: SheetState) => env.DB.prepare("UPDATE google_sheet SET state = ? WHERE id = 1 AND linked_at = ?").bind(JSON.stringify(state), link.linked_at);
    const before = JSON.stringify(plan.before);
    // The ticks and the memory of having made them are saved together, before anything is written to the Sheet.
    const first = [...(records.length ? [insertRecords(env.DB, records, now)] : []), ...(before !== link.state ? [save(plan.before)] : [])];
    if (first.length) await env.DB.batch(first);
    result.ticked = plan.add.length;
    result.removed = plan.remove.length;
    if (plan.writes.length) {
      await writeCells(env, now, f, link.spreadsheet_id, plan.writes);
      await save(plan.after).run();
      for (const w of plan.writes) {
        const r = rows.find((x) => x.key === w.key)!;
        r.date = w.date;
        if (w.count !== null) r.count = w.count;
      }
      result.written = plan.writes.length;
    }
    const skipped = rows.filter((r) => !r.codes.length || r.date === "other").map((r) => `${r.tab}, row ${r.line}: ${r.title}`);
    await env.DB.prepare("UPDATE google_sheet SET busy_until = 0, last_ok = ?, problem = NULL, title = ?, skipped = ? WHERE id = 1 AND linked_at = ?")
      .bind(now, title, JSON.stringify(skipped), link.linked_at).run();
    return result;
  } catch (err) {
    // An edit that could not be made is told to the screen that made it; the sync itself is fine.
    if (err instanceof GoogleError && edit && (err.status === 412 || err.status === 422)) await env.DB.prepare("UPDATE google_sheet SET busy_until = 0 WHERE id = 1").run();
    else await env.DB.prepare("UPDATE google_sheet SET busy_until = 0, problem = ? WHERE id = 1").bind(err instanceof GoogleError ? err.message : "The last sync failed. It will try again.").run();
    throw err;
  }
}

export type TableRow = Pick<SyncRow, "key" | "subject" | "section" | "ref" | "title" | "date" | "count" | "difficulty" | "notes">;
export interface SheetTable { rows: TableRow[]; url: string; ticked: number; removed: number }

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The Sheet as a table for Academy, after a sync pass and, when given one, an edit (D-069). */
export async function sheetTable(env: GoogleEnv, now: number, f: typeof fetch = fetch, input?: unknown): Promise<SheetTable> {
  const edit = input === undefined ? undefined : parseEdit(input, dayKey(now));
  if (edit === null) throw new GoogleError(400, "That is not something this cell can hold.");
  const link = await linked(env);
  if (!link) throw new GoogleError(404, "No Sheet is linked yet.");
  // A minute's pass may be running. It takes a second or two, so wait for it rather than turn Dan away.
  for (let i = 0; i < 12; i++) {
    let rows: SyncRow[] = [];
    const r = await syncSheet(env, now + i * 500, f, true, edit, (all) => { rows = all; });
    if (r.ran) return {
      rows: rows.map(({ key, subject, section, ref, title, date, count, difficulty, notes }) => ({ key, subject, section, ref, title, date, count, difficulty, notes })),
      url: `https://docs.google.com/spreadsheets/d/${link.spreadsheet_id}/edit`, ticked: r.ticked, removed: r.removed,
    };
    await pause(500);
  }
  throw new GoogleError(503, "The Sheet is busy syncing. Try again in a moment.");
}

/** Links a Sheet by its address and runs the first pass. */
export async function linkSheet(env: GoogleEnv, input: unknown, now: number, f: typeof fetch = fetch): Promise<SheetResult> {
  const url = (input as { url?: unknown } | null)?.url;
  const id = typeof url === "string" ? /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,100})(?:[/?#]|$)/.exec(url.trim())?.[1] : undefined;
  if (!id) throw new GoogleError(400, "That is not a Google Sheets link. Copy it from the address bar with the Sheet open.");
  if (!allows(await signIn(env))) throw new GoogleError(409, "Google needs you to sign in again and tick the Google Sheets box.");
  const { title, tabs } = await readSheet(env, now, f, id);
  if (!tabs) throw new GoogleError(422, "No subject tab was found in that Sheet: each needs its specification code (7357, 9FM0 or H446) at the top and Topic and Last Reviewed columns.");
  // Linking the same Sheet again keeps what is known about it; a different one starts afresh.
  await env.DB.prepare(
    `INSERT INTO google_sheet (id, spreadsheet_id, title, linked_at) VALUES (1, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET spreadsheet_id = excluded.spreadsheet_id, title = excluded.title, linked_at = excluded.linked_at,
       state = '{}', started_at = 0, busy_until = 0, last_ok = NULL, problem = NULL, skipped = '[]' WHERE spreadsheet_id <> excluded.spreadsheet_id`,
  ).bind(id, title, now).run();
  return syncSheet(env, now, f, true);
}

/** Stops the sync. The Sheet and the ticks both stay as they are. */
export const unlinkSheet = (env: GoogleEnv) => env.DB.prepare("DELETE FROM google_sheet WHERE id = 1").run();

export const touchesSheet = (kinds: readonly string[]) => kinds.some((k) => k.startsWith("revision."));

/** For waitUntil: the problem is saved for Academy to show, and the next pass tries again. */
export async function syncSheetQuietly(env: GoogleEnv, now: number, f: typeof fetch = fetch, soon = false): Promise<void> {
  try {
    await syncSheet(env, now, f, soon);
  } catch (err) {
    console.error("Sheet sync failed:", err instanceof GoogleError ? err.message : err);
  }
}
