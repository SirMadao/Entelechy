import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { focusMs } from "../../shared/src/timer";
import { openDb, type EntelechyDb } from "../src/db/db";
import {
  finishSession, loadSessions, openSession, pauseSession, resumeSession, startSession, trimSession,
} from "../src/db/timer";
import { applyRemote, deviceId, markSent, pending, write } from "../src/db/write";

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 10, 9, 0);
let n = 0;
const dbs: EntelechyDb[] = [];
const fresh = () => {
  const db = openDb(`test-${++n}`);
  dbs.push(db);
  return db;
};
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete();
});

describe("write path", () => {
  it("keeps one device ID", async () => {
    const db = fresh();
    expect(await deviceId(db)).toBe(await deviceId(db));
  });

  it("queues every new record for sync, in the same transaction", async () => {
    const db = fresh();
    const r = await write(db, "timer.confirm", newId(), {});
    expect((await pending(db)).map((p) => p.id)).toEqual([r.id]);
    await markSent(db, [r.id]);
    expect(await pending(db)).toEqual([]);
    expect(await db.records.get(r.id)).toBeTruthy();
  });

  it("refuses an invalid record and saves nothing", async () => {
    const db = fresh();
    await expect(write(db, "timer.event", "not-an-id", { type: "start", at: T0 })).rejects.toThrow(/bad ref/);
    expect(await db.records.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
  });

  it("saves nothing when a check refuses", async () => {
    const db = fresh();
    await expect(write(db, "timer.confirm", newId(), {}, { check: () => { throw new Error("no"); } })).rejects.toThrow("no");
    expect(await db.records.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
  });
});

describe("records from another device", () => {
  it("are added once however many times they arrive, and not queued here", async () => {
    const phone = fresh();
    const pc = fresh();
    const s = await startSession(phone, { now: T0 });
    await finishSession(phone, s, T0 + 30 * MIN);
    const sent = await pending(phone);

    expect(await applyRemote(pc, sent)).toMatchObject({ added: 2, invalid: 0 });
    expect(await applyRemote(pc, sent)).toMatchObject({ added: 0, invalid: 0 });
    expect(await pending(pc)).toEqual([]);
    const { sessions } = await loadSessions(pc);
    expect(sessions).toHaveLength(1);
    expect(focusMs(sessions[0]!.events)).toBe(30 * MIN);
  });

  it("skips invalid records and counts them", async () => {
    const db = fresh();
    expect(await applyRemote(db, [{ id: "x" }, null])).toMatchObject({ added: 0, invalid: 2 });
  });
});

describe("timer storage", () => {
  it("runs a session with a pause", async () => {
    const db = fresh();
    const id = await startSession(db, { now: T0 });
    await pauseSession(db, id, T0 + 25 * MIN);
    await resumeSession(db, id, T0 + 30 * MIN);
    await finishSession(db, id, T0 + 60 * MIN);
    const [s] = (await loadSessions(db)).sessions;
    expect(s!.state).toBe("finished");
    expect(focusMs(s!.events)).toBe(55 * MIN);
  });

  it("allows one open session per device", async () => {
    const db = fresh();
    const id = await startSession(db, { now: T0 });
    await expect(startSession(db, { now: T0 + MIN })).rejects.toThrow(/already open/);
    expect((await openSession(db))?.id).toBe(id);
    await finishSession(db, id, T0 + 2 * MIN);
    expect(await openSession(db)).toBeNull();
  });

  it("refuses events that would break the session", async () => {
    const db = fresh();
    const id = await startSession(db, { now: T0 });
    await expect(resumeSession(db, id, T0 + MIN)).rejects.toThrow(/Cannot resume/);
    await finishSession(db, id, T0 + 5 * MIN);
    await expect(pauseSession(db, id, T0 + 6 * MIN)).rejects.toThrow(/Cannot pause/);
    expect(await db.records.count()).toBe(2);
  });

  it("trims a finished session; the latest trim wins", async () => {
    const db = fresh();
    const id = await startSession(db, { now: T0 });
    await expect(trimSession(db, id, T0 + MIN)).rejects.toThrow(/finished/);
    await finishSession(db, id, T0 + 60 * MIN);
    await trimSession(db, id, T0 + 40 * MIN);
    await new Promise((r) => setTimeout(r, 2));
    await trimSession(db, id, T0 + 45 * MIN);
    const [s] = (await loadSessions(db)).sessions;
    expect(focusMs(s!.events, undefined, s!.trimEnd)).toBe(45 * MIN);
  });
});

describe("timer presses in the same millisecond", () => {
  it("Pause then End at the same instant still finishes the session in order", async () => {
    const db = fresh();
    const id = await startSession(db, { now: T0 });
    await pauseSession(db, id, T0 + 30 * MIN);
    await finishSession(db, id, T0 + 30 * MIN);
    const { sessions, broken } = await loadSessions(db);
    expect(broken).toEqual([]);
    expect(sessions[0]!.state).toBe("finished");
    expect(focusMs(sessions[0]!.events)).toBe(30 * MIN);
  });
});

describe("practice list and quotes", async () => {
  const { addQuote, createPracticeItem, deletePracticeItem, deleteQuote, editPracticeItem, loadPractice, loadQuotes } = await import("../src/db/practice");
  it("adds, edits and removes practice items and quotes, each queued for sync", async () => {
    const db = fresh();
    const id = await createPracticeItem(db, { domain: "chess", title: " Rook endgames ", minutes: 30 }, T0);
    await editPracticeItem(db, id, { domain: "chess", title: "Rook endgames", minutes: 45 }, T0 + MIN);
    expect((await loadPractice(db)).map((i) => [i.title, i.minutes])).toEqual([["Rook endgames", 45]]);
    await deletePracticeItem(db, id, T0 + 2 * MIN);
    expect(await loadPractice(db)).toEqual([]);
    const q = await addQuote(db, { text: "The art of becoming.", author: "" }, T0);
    expect((await loadQuotes(db)).map((x) => x.text)).toEqual(["The art of becoming."]);
    await deleteQuote(db, q, T0 + MIN);
    expect(await loadQuotes(db)).toEqual([]);
    expect(await pending(db)).toHaveLength(5);
  });
});
