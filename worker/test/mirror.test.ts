import { beforeEach, describe, expect, it } from "vitest";
import { ACTIVITIES } from "../../shared/src/chronos";
import { newId } from "../../shared/src/ids";
import { eventIdFor, forgetAccessToken } from "../src/google";
import { handleApi, type Env } from "../src/index";
import { MAX_CHANGES } from "../src/mirror";
import { makeD1 } from "./d1-shim";
import { fakeGoogle } from "./fake-google";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2027, 0, 10, 9, 0);
const PASS = "correct horse battery staple";
const HOUR = 3_600_000;
const REVISION = ACTIVITIES[0]!.id;

function setup() {
  const g = fakeGoogle();
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: PASS, ASSETS: {}, GOOGLE_CLIENT_ID: "cid", GOOGLE_CLIENT_SECRET: "csecret" } as unknown as Env;
  const background: Promise<unknown>[] = [];
  let clock = NOW;
  const call = (path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) => {
    const headers: Record<string, string> = { origin: ORIGIN };
    if (init.cookie) headers.cookie = init.cookie;
    if (init.body !== undefined) headers["content-type"] = "application/json";
    return handleApi(
      new Request(ORIGIN + path, { method: init.method ?? "GET", headers, redirect: "manual", ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}) }),
      env, clock, g.f, (work) => background.push(work),
    );
  };
  const deviceId = newId();
  let cookie = "";
  const start = async (connectGoogle = true) => {
    const res = await call("/api/pair", { method: "POST", body: { deviceId, name: "PC", passphrase: PASS } });
    cookie = res.headers.get("set-cookie")!.split(";")[0]!;
    if (!connectGoogle) return;
    const { url } = (await (await call("/api/google/connect", { method: "POST", cookie })).json()) as { url: string };
    await call(`/api/google/callback?code=c1&state=${new URL(url).searchParams.get("state")}`);
  };
  /** Pushes records like a device's sync does, then lets the Worker's after-response work finish. */
  const push = async (...records: { kind: string; ref: string; body: unknown }[]) => {
    clock += 1000;
    const res = await call("/api/sync/push", { method: "POST", cookie, body: { records: records.map((r) => ({ id: newId(clock), deviceId, createdAt: clock, ...r })) } });
    expect(((await res.json()) as { rejected: unknown[] }).rejected).toEqual([]);
    await Promise.all(background.splice(0));
  };
  const mirror = async () => (await call("/api/google/mirror", { method: "POST", cookie })).json() as Promise<{ added: number; updated: number; deleted: number; pending: number; connected: boolean }>;
  const block = (start: number, min = 60, subject: string | null = "AQA Maths") => ({ activityId: REVISION, subject, start, end: start + min * 60_000 });
  return { env, g, call, start, push, mirror, block, background };
}

beforeEach(() => forgetAccessToken());

describe("Chronos blocks reach Google Calendar from the Worker (D-052)", () => {
  it("adds, moves, renames and deletes the real event as blocks sync", async () => {
    const { g, start, push, block } = setup();
    await start();
    const id = newId(NOW);
    await push({ kind: "block.create", ref: id, body: block(NOW + 8 * HOUR) });
    const ev = () => g.events.get(eventIdFor(id))!;
    expect(ev().summary).toBe("Revision · AQA Maths");
    expect(ev().start.dateTime).toBe("2027-01-10T17:00:00.000Z");

    await push({ kind: "block.edit", ref: id, body: block(NOW + 9 * HOUR, 90, "OCR Computer Science") });
    expect(ev().summary).toBe("Revision · OCR Computer Science");
    expect(ev().end.dateTime).toBe("2027-01-10T19:30:00.000Z");

    // Renaming one of Dan's own activities renames its events.
    const mine = newId(NOW);
    const piano = { name: "Piano", colour: "#5ee0a8", kind: "practice", defaultMin: 30 };
    await push({ kind: "activity.create", ref: mine, body: piano }, { kind: "block.edit", ref: id, body: { ...block(NOW + 9 * HOUR), activityId: mine, subject: null } });
    expect(ev().summary).toBe("Piano");
    await push({ kind: "activity.edit", ref: mine, body: { ...piano, name: "Piano scales" } });
    expect(ev().summary).toBe("Piano scales");

    await push({ kind: "block.delete", ref: id, body: {} });
    expect(g.events.size).toBe(0);
  });

  it("calls Google only for blocks that changed", async () => {
    const { g, start, push, mirror, block } = setup();
    await start();
    await push({ kind: "block.create", ref: newId(NOW), body: block(NOW + HOUR) });
    const before = g.calls.length;
    expect(await mirror()).toEqual({ connected: true, added: 0, updated: 0, deleted: 0, pending: 0, failed: [] });
    // Timer records do not start a pass at all.
    await push({ kind: "timer.event", ref: newId(NOW), body: { type: "start", at: NOW } });
    expect(g.calls.length).toBe(before);
  });

  it("sends what was planned before connecting, but not the long past", async () => {
    const { g, start, push, mirror, block, call } = setup();
    await start(false);
    const old = newId(NOW);
    const soon = newId(NOW);
    await push(
      { kind: "block.create", ref: old, body: block(NOW - 3 * 24 * HOUR) },
      { kind: "block.create", ref: soon, body: block(NOW + 2 * HOUR) },
    );
    expect(await mirror()).toMatchObject({ connected: false });
    const cookie = (await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "Phone", passphrase: PASS } })).headers.get("set-cookie")!.split(";")[0]!;
    const { url } = (await (await call("/api/google/connect", { method: "POST", cookie })).json()) as { url: string };
    await call(`/api/google/callback?code=c1&state=${new URL(url).searchParams.get("state")}`);
    expect(await mirror()).toMatchObject({ connected: true, added: 1 });
    expect([...g.events.keys()]).toEqual([eventIdFor(soon)]);
  });

  it("catches up after Google was down; the failed pass is only logged", async () => {
    const { g, start, push, mirror, block, call } = setup();
    await start();
    g.setDown(true);
    const id = newId(NOW);
    await push({ kind: "block.create", ref: id, body: block(NOW + HOUR) }); // does not throw
    expect(g.events.size).toBe(0);
    const failed = await call("/api/google/mirror", { method: "POST", cookie: (await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "Phone", passphrase: PASS } })).headers.get("set-cookie")!.split(";")[0]! });
    expect(failed.status).toBe(502);
    g.setDown(false);
    expect(await mirror()).toMatchObject({ added: 1 });
    expect(g.events.has(eventIdFor(id))).toBe(true);
  });

  it("sends a waiting block when the app asks", async () => {
    const { g, start, mirror, push, block, env } = setup();
    await start();
    const id = newId(NOW);
    // Simulate a pass that never ran: put the record straight into the store.
    await env.DB.prepare("INSERT INTO records (id, kind, ref, device_id, created_at, body, received_at) VALUES (?, 'block.create', ?, 'd', ?, ?, ?)")
      .bind(newId(NOW), id, NOW, JSON.stringify(block(NOW + HOUR)), NOW).run();
    expect(g.events.size).toBe(0);
    expect(await mirror()).toMatchObject({ added: 1, pending: 0 });
    expect(g.events.has(eventIdFor(id))).toBe(true);
    await push({ kind: "block.delete", ref: id, body: {} });
    expect(g.events.size).toBe(0);
  });

  it("takes over an event the app added before, and respects a delete made in Google", async () => {
    const { g, start, push, mirror, block, call } = setup();
    await start();
    const id = newId(NOW);
    const b = block(NOW + HOUR);
    // The old app path added the event directly; the mirror finds it (409) and matches it.
    const cookie = (await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "Phone", passphrase: PASS } })).headers.get("set-cookie")!.split(";")[0]!;
    await call("/api/google/events", { method: "POST", cookie, body: { blockId: id, title: "Revision · AQA Maths", start: b.start, end: b.end } });
    await push({ kind: "block.create", ref: id, body: b });
    expect(g.events.size).toBe(1);

    // Dan deletes it in Google. Moving the block does not bring it back.
    await call("/api/google/events/delete", { method: "POST", cookie, body: { calendarId: "ent-cal", eventId: eventIdFor(id) } });
    await push({ kind: "block.edit", ref: id, body: block(NOW + 2 * HOUR) });
    expect(g.events.size).toBe(0);
    expect(await mirror()).toMatchObject({ added: 0, updated: 0 });
  });

  it("works through a large backlog a few changes at a time, soonest first", async () => {
    const { g, start, mirror, env, block } = setup();
    await start();
    const ids = Array.from({ length: MAX_CHANGES + 5 }, (_, i) => ({ id: newId(NOW), at: NOW + (i + 1) * HOUR }));
    for (const { id, at } of ids) {
      await env.DB.prepare("INSERT INTO records (id, kind, ref, device_id, created_at, body, received_at) VALUES (?, 'block.create', ?, 'd', ?, ?, ?)")
        .bind(newId(NOW), id, NOW, JSON.stringify(block(at, 30)), NOW).run();
    }
    expect(await mirror()).toMatchObject({ added: MAX_CHANGES, pending: 5 });
    expect(g.events.has(eventIdFor(ids[0]!.id))).toBe(true);
    expect(g.events.has(eventIdFor(ids.at(-1)!.id))).toBe(false);
    expect(await mirror()).toMatchObject({ added: 5, pending: 0 });
    expect(g.events.size).toBe(MAX_CHANGES + 5);
  });

  it("reuses the Entelechy calendar after signing in again", async () => {
    const { g, start, push, block, call } = setup();
    await start();
    await push({ kind: "block.create", ref: newId(NOW), body: block(NOW + HOUR) });
    const cookie = (await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "Phone", passphrase: PASS } })).headers.get("set-cookie")!.split(";")[0]!;
    await call("/api/google/disconnect", { method: "POST", cookie });
    const { url } = (await (await call("/api/google/connect", { method: "POST", cookie })).json()) as { url: string };
    await call(`/api/google/callback?code=c1&state=${new URL(url).searchParams.get("state")}`);
    await push({ kind: "block.create", ref: newId(NOW), body: block(NOW + 3 * HOUR) });
    expect(g.calls.filter((c) => c.url.endsWith("/calendars") && c.method === "POST")).toHaveLength(1);
    expect(g.events.size).toBe(2);
  });

  it("carries on past a block Google refuses, and says which (review 006, S3)", async () => {
    const { g, start, push, mirror, block } = setup();
    await start();
    const bad = newId(NOW);
    g.refuse.add(eventIdFor(bad));
    const good = newId(NOW + 1);
    // The refused block is soonest, so it used to stop the pass before the other one.
    await push({ kind: "block.create", ref: bad, body: block(NOW + HOUR) }, { kind: "block.create", ref: good, body: block(NOW + 5 * HOUR) });
    expect(g.events.has(eventIdFor(good))).toBe(true);
    const r = (await mirror()) as unknown as { failed: { blockId: string }[]; added: number };
    expect(r.failed.map((x) => x.blockId)).toEqual([bad]);
    expect(r.added).toBe(0);
  });
});

describe("Google sign-in problems (review 006, S4)", () => {
  it("keeps the sign-in when Google refuses the client secret", async () => {
    const { env, g, call, start } = setup();
    await start();
    forgetAccessToken();
    g.setRefreshError("invalid_client");
    const cookie = (await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "PC2", passphrase: PASS } })).headers.get("set-cookie")!.split(";")[0]!;
    const res = await call(`/api/google/events?from=${NOW}&to=${NOW + HOUR}`, { cookie });
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toMatch(/client ID or secret/);
    expect(await env.DB.prepare("SELECT 1 AS ok FROM google_auth WHERE id = 1").first()).not.toBeNull();
  });

  it("says to connect again when the stored sign-in can't be read after the secret changed", async () => {
    const { env, call, start } = setup();
    await start();
    forgetAccessToken();
    (env as unknown as { GOOGLE_CLIENT_SECRET: string }).GOOGLE_CLIENT_SECRET = "a new secret";
    const cookie = (await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "PC2", passphrase: PASS } })).headers.get("set-cookie")!.split(";")[0]!;
    const res = await call(`/api/google/events?from=${NOW}&to=${NOW + HOUR}`, { cookie });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toMatch(/Connect Google again/);
  });
});
