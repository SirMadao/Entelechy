import { beforeEach, describe, expect, it } from "vitest";
import { SHEET_DEVICE } from "../../shared/src/academy/sheet-sync";
import { newId } from "../../shared/src/ids";
import { forgetAccessToken, SCOPE } from "../src/google";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";
import { fakeGoogle } from "./fake-google";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2027, 0, 10, 9, 0);
const PASS = "correct horse battery staple";
const TAB = "Dan's Maths";
const day = (iso: string) => Date.parse(iso) / 86_400_000 + 25569;

async function setup() {
  const g = fakeGoogle();
  const link = `https://docs.google.com/spreadsheets/d/${g.sheet.id}/edit?gid=1#gid=1`;
  g.sheet.tabs = {
    [TAB]: [
      ["AQA A Level Maths (7357)"], ["", "Topics"], ["", "=COUNTA(B6:B)"], [],
      ["Ref", "Topic", "Last Reviewed", "Days Since", "Difficulty", "# of Reviews", "Progress", "Notes"],
      ["Pure: Algebra"],
      ["B", "Partial fractions", day("2027-01-02"), "=TODAY()-C7", 2, 3, "=REPT(F7)", "my note"],
      ["B", "Surds and rationalising denominators", "", "=TODAY()-C8", 1, 0, "=REPT(F8)", ""],
      ["Z", "Something not in the spec", "", "", "", 0],
    ],
    Tracker: [["Pure Math Topics", "Last Reviewed"], ["Circles", "1/1"]],
  };
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: PASS, ASSETS: {}, GOOGLE_CLIENT_ID: "cid", GOOGLE_CLIENT_SECRET: "csecret" } as unknown as Env;
  const background: Promise<unknown>[] = [];
  const deviceId = newId();
  const w = { now: NOW, cookie: "" };
  const call = async (path: string, body?: unknown) => {
    const res = await handleApi(new Request(ORIGIN + path, {
      method: body === undefined ? "GET" : "POST", redirect: "manual",
      headers: { origin: ORIGIN, "content-type": "application/json", cookie: w.cookie }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }), env, w.now, g.f, (work) => background.push(work));
    await Promise.all(background.splice(0));
    return res;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = async (path: string, body?: unknown): Promise<any> => (await call(path, body)).json();
  w.cookie = (await call("/api/pair", { deviceId, name: "PC", passphrase: PASS })).headers.get("set-cookie")!.split(";")[0]!;
  const connect = async () => {
    const { url } = await json("/api/google/connect", { back: "academy" });
    return (await call(`/api/google/callback?code=c1&state=${new URL(url).searchParams.get("state")}`)).headers.get("location");
  };
  const push = (kind: string, ref: string, body: unknown) =>
    json("/api/sync/push", { records: [{ id: newId(w.now), deviceId, createdAt: w.now, kind, ref, body }] });
  const pulled = async () => (await json("/api/sync/pull?after=0")).records as { kind: string; ref: string; deviceId: string; body: { topic: string; on: string } }[];
  const row = (line: number) => g.sheet.tabs[TAB]![line - 1]!;
  return { g, env, w, call, json, connect, push, pulled, row, link };
}

beforeEach(() => forgetAccessToken());

describe("the revision Sheet (D-064)", () => {
  it("links from Academy, ticks what the Sheet has and lists rows it can't place", async () => {
    const { json, connect, pulled, link } = await setup();
    expect(await connect()).toBe(`${ORIGIN}/#/academy?google=connected`);
    expect(await json("/api/google/sheet/link", { url: link })).toEqual({ ran: true, ticked: 1, removed: 0, written: 0 });
    expect(await pulled()).toMatchObject([{ kind: "revision.tick", deviceId: SHEET_DEVICE, body: { subject: "aqa-7357", topic: "B10", on: "2027-01-02" } }]);
    const s = await json("/api/google/sheet");
    expect(s).toMatchObject({ connected: true, allowed: true, sheet: { title: "Revision", lastOk: NOW, problem: null } });
    expect(s.sheet.skipped).toEqual([`${TAB}, row 9: Something not in the spec`]);
  });

  it("writes only the two cells of a ticked topic, and puts them back on undo", async () => {
    const { g, json, connect, push, row, link } = await setup();
    await connect();
    await json("/api/google/sheet/link", { url: link });
    const before = structuredClone(g.sheet.tabs);
    const id = newId(NOW);
    await push("revision.tick", id, { subject: "aqa-7357", topic: "B2", on: "2027-01-10" });
    expect(row(8)).toEqual(["B", "Surds and rationalising denominators", day("2027-01-10"), "=TODAY()-C8", 1, 1, "=REPT(F8)", ""]);
    const others = structuredClone(g.sheet.tabs);
    others[TAB]![7] = before[TAB]![7]!;
    expect(others).toEqual(before);
    await push("revision.delete", id, {});
    expect(g.sheet.tabs).toEqual(before);
  });

  it("notices a Sheet change on an ordinary pull, about once a minute", async () => {
    const { g, w, json, connect, pulled, row, link } = await setup();
    await connect();
    await json("/api/google/sheet/link", { url: link });
    row(8)[2] = day("2027-01-09");
    const calls = g.calls.length;
    await pulled();
    expect(g.calls.length).toBe(calls); // too soon
    w.now += 60_000;
    await pulled();
    expect((await pulled()).map((r) => r.body.on)).toEqual(["2027-01-02", "2027-01-09"]);
    w.now += 60_000;
    const posts = g.calls.filter((c) => c.method === "POST").length;
    await pulled();
    expect(await pulled()).toHaveLength(2);
    expect(g.calls.filter((c) => c.method === "POST").length).toBe(posts); // nothing echoed back
  });

  it("edits the Sheet from Academy's table: the cell, the tick and nothing else (D-069)", async () => {
    const { g, json, connect, pulled, row, link } = await setup();
    await connect();
    await json("/api/google/sheet/link", { url: link });
    const table = await json("/api/google/sheet/table");
    expect(table.rows).toHaveLength(3);
    expect(table.rows[1]).toEqual({ key: expect.any(String), subject: "aqa-7357", section: "Pure: Algebra", ref: "B", title: "Surds and rationalising denominators", date: null, count: 0, difficulty: 1, notes: "" });
    const { key } = table.rows[1];
    const before = structuredClone(g.sheet.tabs);
    const after = await json("/api/google/sheet/edit", { key, change: { date: "2027-01-10", count: 1 }, seen: { date: null, count: 0 } });
    expect(after).toMatchObject({ ticked: 1, removed: 0 });
    expect(after.rows[1]).toMatchObject({ date: "2027-01-10", count: 1 });
    expect((await pulled()).at(-1)!.body).toMatchObject({ topic: "B2", on: "2027-01-10" });
    // Undoing it clears the date and takes the tick back.
    expect(await json("/api/google/sheet/edit", { key, change: { date: null, count: 0 }, seen: { date: "2027-01-10", count: 1 } })).toMatchObject({ removed: 1 });
    expect(g.sheet.tabs).toEqual(before);
    await json("/api/google/sheet/edit", { key, change: { difficulty: 4 }, seen: { difficulty: 1 } });
    await json("/api/google/sheet/edit", { key, change: { notes: "1/2 done" }, seen: { notes: "" } });
    expect(row(8)).toEqual(["B", "Surds and rationalising denominators", "", "=TODAY()-C8", 4, 0, "=REPT(F8)", "1/2 done"]);
    expect(g.calls.filter((c) => c.method === "POST" && c.url.includes("sheets.")).map((c) => JSON.parse(c.body).valueInputOption).at(-1)).toBe("RAW");
  });

  it("refuses an edit when the cell changed in the Sheet, holds a formula or the row has gone", async () => {
    const { g, call, json, connect, row, link } = await setup();
    await connect();
    await json("/api/google/sheet/link", { url: link });
    const { key } = (await json("/api/google/sheet/table")).rows[0];
    row(7)[4] = 5;
    row(7)[5] = "=1+1";
    const before = structuredClone(g.sheet.tabs);
    const edit = async (body: unknown) => (await call("/api/google/sheet/edit", body)).status;
    expect(await edit({ key, change: { difficulty: 1 }, seen: { difficulty: 2 } })).toBe(412);
    expect(await edit({ key, change: { count: 1 }, seen: { count: 3 } })).toBe(422);
    expect(await edit({ key: "gone", change: { count: 1 }, seen: { count: 3 } })).toBe(412);
    expect(await edit({ key, change: { difficulty: 9 }, seen: { difficulty: 5 } })).toBe(400);
    expect(g.sheet.tabs).toEqual(before);
    expect((await json("/api/google/sheet")).sheet.problem).toBeNull();
    expect((await json("/api/google/sheet/table")).rows[0].difficulty).toBe(5); // the lock was let go
  });

  it("does not run two passes at once, and lets go of one that died", async () => {
    const { env, w, json, connect, link } = await setup();
    await connect();
    await json("/api/google/sheet/link", { url: link });
    await env.DB.prepare("UPDATE google_sheet SET busy_until = ?").bind(NOW + 60_000).run();
    expect(await json("/api/google/sheet/sync", {})).toMatchObject({ ran: false });
    w.now += 61_000;
    expect(await json("/api/google/sheet/sync", {})).toMatchObject({ ran: true });
  });

  it("keeps the tick and says why when Google fails, then catches up", async () => {
    const { g, w, json, connect, push, row, link } = await setup();
    await connect();
    await json("/api/google/sheet/link", { url: link });
    g.sheet.down = true;
    expect((await push("revision.tick", newId(NOW), { subject: "aqa-7357", topic: "B2", on: "2027-01-10" })).accepted).toHaveLength(1);
    expect((await json("/api/google/sheet")).sheet.problem).toMatch(/Google Sheets refused \(503\)/);
    g.sheet.down = false;
    w.now += 60_000;
    expect(await json("/api/google/sheet/sync", {})).toMatchObject({ written: 1 });
    expect(row(8)[5]).toBe(1);
    expect((await json("/api/google/sheet")).sheet.problem).toBeNull();
  });

  it("works for Chronos without Sheets access, and asks for it in Academy", async () => {
    const { g, call, json, connect, link } = await setup();
    g.setScope(SCOPE);
    expect(await connect()).toBe(`${ORIGIN}/#/academy?google=no-sheets`);
    expect(await json("/api/google/status")).toMatchObject({ connected: true });
    expect(await json("/api/google/sheet")).toMatchObject({ connected: true, allowed: false });
    expect((await call("/api/google/sheet/link", { url: link })).status).toBe(409);
  });

  it("refuses links that are not a Sheet Dan can open or have no subject tab", async () => {
    const { g, call, connect, link } = await setup();
    await connect();
    const status = async (url: unknown) => (await call("/api/google/sheet/link", { url })).status;
    expect(await status("https://evil.example/spreadsheets/d/sheet-id-0123456789abcdef")).toBe(400);
    expect(await status(`https://docs.google.com/spreadsheets/d/${"x".repeat(30)}/edit`)).toBe(404);
    delete g.sheet.tabs[TAB];
    expect(await status(link)).toBe(422);
  });

  it("takes Sheet ticks back from a restored export, and unlinking deletes nothing", async () => {
    const { g, env, json, connect, pulled, link } = await setup();
    await connect();
    await json("/api/google/sheet/link", { url: link });
    const [{ seq: _seq, ...record }] = (await pulled()) as unknown as [{ seq: number }];
    await env.DB.prepare("DELETE FROM records").run();
    expect((await json("/api/sync/push", { records: [record] })).accepted).toHaveLength(1);
    const cells = structuredClone(g.sheet.tabs);
    await json("/api/google/sheet/unlink", {});
    expect((await json("/api/google/sheet")).sheet).toBeNull();
    expect(await pulled()).toHaveLength(1);
    expect(g.sheet.tabs).toEqual(cells);
  });
});
