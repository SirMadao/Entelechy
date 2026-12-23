import { describe, expect, it } from "vitest";
import { londonInstant } from "../../shared/src/chronos";
import { newId } from "../../shared/src/ids";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";

// Every figure here is made up.
const ORIGIN = "https://entelechy.example";
const START = londonInstant("2027-01-13", 9 * 60);
const H = 3_600_000;

async function setup() {
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: "pass", ASSETS: {} } as unknown as Env;
  const call = async (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}, now = START) => {
    const res = await handleApi(new Request(ORIGIN + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env, now);
    return { status: res.status, body: (await res.json()) as any, cookie: res.headers.get("set-cookie")?.split(";")[0] };
  };
  const cookie = (await call("/api/pair", "POST", { deviceId: newId(), name: "PC", passphrase: "pass" }, { origin: ORIGIN })).cookie!;
  const mine = { cookie, origin: ORIGIN };
  const newKey = async () => (await call("/api/iphone/key", "POST", {}, mine)).body.key as string;
  /** As Shortcuts sends it: no cookie, no origin. */
  const send = (key: string, data: unknown, now = START) => call("/api/iphone", "POST", { key, data }, {}, now);
  const records = async () => (await call("/api/sync/pull", "GET", undefined, mine)).body.records as { kind: string; body: any }[];
  return { call, mine, newKey, send, records };
}

describe("health from the iPhone", () => {
  it("needs the key, and the key opens nothing else", async () => {
    const { call, mine, newKey, send, records } = await setup();
    expect((await send("", "steps | 12 Jan 2027 | 5")).status).toBe(401);
    const key = await newKey();
    expect((await send("wrong", "steps | 12 Jan 2027 | 5")).status).toBe(401);
    expect(await records()).toEqual([]);
    expect((await call("/api/iphone/key", "POST", {})).status).toBe(403);
    expect((await call("/api/iphone/key", "POST", {}, { origin: ORIGIN })).status).toBe(401);
    expect((await call("/api/sync/pull", "GET", undefined, { cookie: `ent_device=${key}` })).status).toBe(401);
    expect((await send(key, "steps | 12 Jan 2027 | 5")).status).toBe(200);
    // Replacing it, then turning it off, cuts off the old one.
    const second = await newKey();
    expect((await send(key, "")).status).toBe(401);
    await call("/api/iphone/key", "DELETE", undefined, mine);
    expect((await send(second, "")).status).toBe(401);
  });

  it("saves each day once, and says what arrived without the figures", async () => {
    const { call, mine, newKey, send, records } = await setup();
    const key = await newKey();
    const data = "steps | 11 Jan 2027 at 00:00 | 10\nsteps | 12 Jan 2027 at 00:00 | 7654\nsleep | 12 Jan 2027 at 23:10 | 13 Jan 2027 at 07:00 | Asleep\nheart | 12 Jan 2027 at 08:00 | 61\nrubbish";
    const { body } = await send(key, data);
    expect(body).toEqual({ message: "Got 1 night of sleep, 1 day of steps, 1 day of heart rate. 1 line couldn’t be read." });
    await send(key, data.split("\n"));
    expect((await records()).map((r) => [r.kind, r.body.on])).toEqual([["health.sleep", "2027-01-13"], ["health.pulse", "2027-01-12"], ["health.steps", "2027-01-12"]]);
    const { key: status } = (await call("/api/iphone/key", "GET", undefined, mine)).body;
    expect(status).toEqual({ createdAt: START, lastAt: START, note: body.message });
  });

  it("saves today's steps at most every two hours, and never fewer", async () => {
    const { newKey, send, records } = await setup();
    const key = await newKey();
    const today = (n: number, now: number) => send(key, `steps | 13 Jan 2027 at 00:00 | ${n}`, now);
    await today(100, START);
    await today(200, START + H);
    await today(300, START + 2 * H);
    await today(250, START + 5 * H);
    await send(key, "steps | 13 Jan 2027 at 00:00 | 900", START + 24 * H);
    expect((await records()).map((r) => r.body.steps)).toEqual([100, 300, 900]);
  });

  it("takes back its own records from a restored export", async () => {
    const { call, mine, newKey, send, records } = await setup();
    await send(await newKey(), "heart | 12 Jan 2027 at 08:00 | 61");
    const { seq: _, ...r } = (await records())[0] as any;
    expect((await call("/api/sync/push", "POST", { records: [{ ...r, id: newId(START) }] }, mine)).body.rejected).toEqual([]);
  });
});
