import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SUBJECTS } from "../../shared/src/academy/subjects";
import { newId } from "../../shared/src/ids";
import { BRIEFING_KINDS, CONTEXT_KINDS, dayFacts, nexusContext } from "../../shared/src/nexus";
import { loadAcademy, loadMarks } from "../src/db/academy";
import { loadAthlete, logStretch } from "../src/db/athlete";
import { createBlock, loadBlocks } from "../src/db/chronos";
import { byKind, openDb, type EntelechyDb } from "../src/db/db";
import { loadProgressionChoices, progressOf } from "../src/db/progression";
import { finishSession, loadSessions, startSession } from "../src/db/timer";
import { createTodo, loadTodos, tickTodo } from "../src/db/todos";
import { write } from "../src/db/write";

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 13, 9, 0);
let n = 0;
const dbs: EntelechyDb[] = [];
const open = (name = `cache-${++n}`) => { const db = openDb(name); dbs.push(db); return db; };
afterEach(async () => { vi.restoreAllMocks(); for (const db of dbs.splice(0)) await db.delete(); });
const REVISION = "00000000-0000-7000-8000-000000000001";
const tick = (db: EntelechyDb) => write(db, "revision.tick", newId(), { subject: SUBJECTS[0]!.id, topic: SUBJECTS[0]!.topics[0]![0], on: "2027-01-13" });
const todo = { title: "Read", list: "day", on: "2027-01-13" } as const;

describe("records kept in memory", () => {
  it("reads a kind from storage once, however many screens ask", async () => {
    const db = open();
    await createTodo(db, todo);
    const getAll = vi.spyOn(IDBIndex.prototype, "getAll");
    const [a, b] = await Promise.all([loadTodos(db), loadTodos(db)]);
    expect(await loadTodos(db)).toBe(a);
    expect(b).toEqual(a);
    expect(getAll).toHaveBeenCalledTimes(1);
  });

  it("sees a new record at once, and leaves other kinds alone", async () => {
    const db = open();
    const id = await createTodo(db, todo);
    const [before, blocks] = await Promise.all([loadTodos(db), loadBlocks(db)]);
    expect(before[0]!.doneAt).toBeNull();
    await tickTodo(db, id, true);
    expect((await loadTodos(db))[0]!.doneAt).not.toBeNull();
    expect(await loadBlocks(db)).toBe(blocks);
  });

  it("sees what another tab wrote", async () => {
    const db = open("cache-tabs");
    const other = open("cache-tabs");
    await loadTodos(db);
    await createTodo(other, todo);
    expect(await loadTodos(db)).toHaveLength(1);
  });

  it("does not keep what an undone transaction saw", async () => {
    const db = open();
    await loadTodos(db);
    await expect(db.transaction("rw", db.records, db.outbox, db.meta, async () => {
      await createTodo(db, { ...todo, title: "Undone" });
      expect(await loadTodos(db)).toHaveLength(1);
      throw new Error("undo");
    })).rejects.toThrow("undo");
    expect(await loadTodos(db)).toHaveLength(0);
    // The same number of records as the undone write left: it must not come back.
    await createTodo(db, { ...todo, title: "Kept" });
    expect((await loadTodos(db)).map((t) => t.title)).toEqual(["Kept"]);
  });

  it("never misses a record that arrives while others are being read", async () => {
    const db = open();
    for (let i = 0; i < 20; i++) {
      const reading = [loadTodos(db), loadTodos(db)];
      await createTodo(db, { ...todo, title: `${i}` });
      expect(await loadTodos(db)).toHaveLength(i + 1);
      await Promise.all(reading);
    }
  });

  it("a revision tick does not make the papers, marks or exams look new", async () => {
    const db = open();
    const before = await loadMarks(db);
    await tick(db);
    const after = await loadAcademy(db);
    expect(after.ticks).toHaveLength(1);
    for (const part of ["papers", "attempts", "exams"] as const) expect(after[part]).toBe(before[part]);
  });

  it("gives Nexus the same figures as reading every record", async () => {
    const db = open();
    await createBlock(db, newId(T0), { activityId: REVISION, subject: null, start: T0, end: T0 + 50 * MIN }, T0 - MIN);
    await finishSession(db, await startSession(db, { now: T0, activityId: REVISION }), T0 + 50 * MIN);
    await createTodo(db, todo);
    await logStretch(db, "morning", T0, T0);
    const all = await db.records.toArray();
    const now = T0 + 60 * MIN;
    expect(nexusContext(await byKind(db, CONTEXT_KINDS), now)).toEqual(nexusContext(all, now));
    const facts = (records: typeof all) => { const f = dayFacts(records, null, now); return { exam: f.nextExam, topic: f.topTopic(), day: f.on("2027-01-13") }; };
    expect(facts(await byKind(db, BRIEFING_KINDS))).toEqual(facts(all));
  });
});

describe("shared progression", () => {
  const read = async (db: EntelechyDb) => {
    const [{ sessions }, marks, blocks, athlete, todos, choices] = await Promise.all([loadSessions(db), loadMarks(db), loadBlocks(db), loadAthlete(db), loadTodos(db), loadProgressionChoices(db)]);
    return { sessions, ...marks, blocks, athlete: athlete.events, todos, choices };
  };

  it("is worked out once for the same records, and again for new ones or a new minute", async () => {
    const db = open();
    await finishSession(db, await startSession(db, { now: T0 }), T0 + 50 * MIN);
    const now = T0 + 60 * MIN;
    const first = progressOf(await read(db), now);
    expect(first.total).toBe(50);
    expect(progressOf(await read(db), now + 5000)).toBe(first);
    expect(progressOf(await read(db), now + MIN)).not.toBe(first);
    // A running session is shared as well, until it earns more or changes.
    const live = (ends: number) => ({ id: "live", activityId: null, confirmed: false, live: true, events: [{ type: "start" as const, at: now - 5 * MIN }, { type: "finish" as const, at: ends }] });
    const running = progressOf(await read(db), now, live(now));
    expect(running).not.toBe(first);
    expect(progressOf(await read(db), now, live(now))).toBe(running);
    expect(progressOf(await read(db), now, live(now - MIN))).not.toBe(running);
    await logStretch(db, "morning", now, now);
    expect(progressOf(await read(db), now + MIN).total).toBeGreaterThan(50);
  });
});
