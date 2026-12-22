import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { acknowledgeBroken, findOverlaps, keepBoth, keepSession, loadAttention } from "../src/db/attention";
import { openDb, type EntelechyDb } from "../src/db/db";
import { currentSession, finishSession, loadSessions, OTHER_DEVICE_LIVE_MS, startSession } from "../src/db/timer";
import { deviceId } from "../src/db/write";
import { applyRemote, setMeta } from "../src/db/write";

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 10, 9, 0);
let n = 0;
const dbs: EntelechyDb[] = [];
const fresh = () => {
  const db = openDb(`attention-${++n}`);
  dbs.push(db);
  return db;
};
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete();
});

/** A finished session made on another device, as it arrives by sync. */
async function remoteSession(db: EntelechyDb, from: number, to: number): Promise<string> {
  const device = newId(from);
  const ref = newId(from);
  const ev = (type: string, at: number) => ({ id: newId(at), kind: "timer.event", ref, deviceId: device, createdAt: at, body: { type, at } });
  await applyRemote(db, [ev("start", from), ev("finish", to)]);
  return ref;
}

describe("needs attention (review 006, M3)", () => {
  it("is empty when nothing is wrong", async () => {
    const db = fresh();
    const s = await startSession(db, { now: T0 });
    await finishSession(db, s, T0 + 30 * MIN);
    expect((await loadAttention(db)).count).toBe(0);
  });

  it("asks about two devices timing the same minutes, until Dan keeps one or both", async () => {
    const db = fresh();
    const mine = await startSession(db, { now: T0 });
    await finishSession(db, mine, T0 + 60 * MIN);
    const theirs = await remoteSession(db, T0 + 30 * MIN, T0 + 90 * MIN);
    const a = await loadAttention(db);
    expect(a.overlaps).toHaveLength(1);
    expect(a.overlaps[0]!.ms).toBe(30 * MIN);

    await keepBoth(db, mine, theirs);
    expect((await loadAttention(db)).count).toBe(0);
  });

  it("finds an overlap whatever order the sessions come in, past ones that don't touch it", async () => {
    const db = fresh();
    const mine = await startSession(db, { now: T0 });
    await finishSession(db, mine, T0 + 200 * MIN);
    await remoteSession(db, T0 + 300 * MIN, T0 + 330 * MIN);
    await remoteSession(db, T0 + 10 * MIN, T0 + 20 * MIN);
    await remoteSession(db, T0 + 180 * MIN, T0 + 240 * MIN);
    const { sessions } = await loadSessions(db);
    expect(findOverlaps([...sessions].reverse()).map((o) => o.ms)).toEqual([10 * MIN, 20 * MIN]);
  });

  it("keeping one session discards the other", async () => {
    const db = fresh();
    const mine = await startSession(db, { now: T0 });
    await finishSession(db, mine, T0 + 60 * MIN);
    const theirs = await remoteSession(db, T0, T0 + 60 * MIN);
    await keepSession(db, theirs);
    const { sessions } = await loadSessions(db);
    expect(sessions.find((s) => s.id === theirs)!.discarded).toBe(true);
    expect((await loadAttention(db)).overlaps).toHaveLength(0);
  });

  it("reports a broken session until Dan has seen it", async () => {
    const db = fresh();
    const ref = newId(T0);
    const device = newId(T0);
    // Two finishes: the second cannot follow the first.
    await applyRemote(db, [
      { id: newId(T0), kind: "timer.event", ref, deviceId: device, createdAt: T0, body: { type: "start", at: T0 } },
      { id: newId(T0 + MIN), kind: "timer.event", ref, deviceId: device, createdAt: T0 + MIN, body: { type: "finish", at: T0 + MIN } },
      { id: newId(T0 + 2 * MIN), kind: "timer.event", ref, deviceId: device, createdAt: T0 + 2 * MIN, body: { type: "finish", at: T0 + 2 * MIN } },
    ]);
    const a = await loadAttention(db);
    expect(a.broken).toEqual([{ id: ref, startedAt: T0 }]);
    await acknowledgeBroken(db, ref);
    expect((await loadAttention(db)).broken).toHaveLength(0);
  });

  it("counts refused and held records once each", async () => {
    const db = fresh();
    await setMeta(db, "sync.rejected", [{ id: "a", problem: "bad" }, { id: "b", problem: "bad" }]);
    await setMeta(db, "sync.held", [{ id: "x" }]);
    const a = await loadAttention(db);
    expect(a).toMatchObject({ held: 1, count: 2 });
    expect(a.rejected).toHaveLength(2);
  });
});

describe("the running session Cockpit and Odyssey show (review 006, S2)", () => {
  it("prefers this device's session, and ignores an old one left running on another device", async () => {
    const db = fresh();
    const me = await deviceId(db);
    const ref = newId(T0);
    const other = newId(T0);
    await applyRemote(db, [{ id: newId(T0), kind: "timer.event", ref, deviceId: other, createdAt: T0, body: { type: "start", at: T0 } }]);
    let { sessions } = await loadSessions(db);
    expect(currentSession(sessions, me, T0 + 60 * MIN)?.id).toBe(ref);
    expect(currentSession(sessions, me, T0 + OTHER_DEVICE_LIVE_MS + MIN)).toBeNull();

    const mine = await startSession(db, { now: T0 + 30 * MIN });
    ({ sessions } = await loadSessions(db));
    expect(currentSession(sessions, me, T0 + 60 * MIN)?.id).toBe(mine);
  });
});
