import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { londonInstant } from "../../shared/src/chronos";
import { sleeping } from "../../shared/src/health";
import { openDb, type EntelechyDb } from "../src/db/db";
import { loadHealth } from "../src/db/health";
import { loadSessions, openSession } from "../src/db/timer";
import { createTodo, loadTodos } from "../src/db/todos";
import { askNexus } from "../src/nexus/nexus";

const T0 = londonInstant("2027-01-14", 15 * 60);
const MIN = 60_000;
let n = 0;
let db: EntelechyDb;
const fresh = () => (db = openDb(`deeds-${++n}`));
const say = async (said: string, at = T0) => (await askNexus(db, said, at)).reply;
afterEach(async () => { vi.useRealTimers(); await db?.delete(); });

describe("Nexus does everyday actions at once (D-090)", () => {
  it("adds, ticks and reads to-dos, and takes them back", async () => {
    fresh();
    expect(await say("add milk to my list")).toBe("Milk, on today's list, sir.");
    expect(await say("add milk to my to-do list", T0 + 1)).toBe("Milk is already on today's list, sir.");
    expect(await say("add boots to tomorrow's list", T0 + 2)).toBe("Boots, on tomorrow's list, sir.");
    expect(await say("undo that", T0 + 3)).toBe("Boots is off the list, sir.");
    expect(await say("undo that", T0 + 4)).toBe("There's nothing I can take back, sir.");
    expect(await say("I've done the milk", T0 + 5)).toBe("Milk, ticked off, sir.");
    expect((await loadTodos(db)).map((t) => [t.title, t.doneAt !== null])).toEqual([["Milk", true]]);
    expect(await say("tick bread off my list", T0 + 6)).toBe("I can't find \"bread\" on your lists, sir.");
  });

  it("leaves logging and revision to Core unless a to-do has that very name", async () => {
    fresh();
    const actions = async (said: string) => (await askNexus(db, said, T0)).actions.map((a) => a.type);
    expect(await actions("done 20 sit-ups")).toEqual(["workout"]);
    expect(await actions("tick off morning stretch")).toEqual(["stretch"]);
    expect((await askNexus(db, "tick off integration by parts", T0)).choose?.length).toBeGreaterThan(1);
    await createTodo(db, { title: "Integration by parts", list: "day", on: "2027-01-14" }, T0);
    await createTodo(db, { title: "Buy milk", list: "day", on: "2027-01-14" }, T0);
    expect(await say("tick off integration by parts", T0 + 1)).toBe("Integration by parts, ticked off, sir.");
    expect(await say("tick off milk", T0 + 2)).toBe("Buy milk, ticked off, sir.");
  });

  it("runs the focus timer", async () => {
    fresh();
    expect(await say("stop the timer")).toBe("Nothing is running on this device, sir.");
    expect(await say("start maths for 45 minutes")).toBe("Maths, 45 minutes, starting now, sir.");
    expect(await openSession(db)).toMatchObject({ subject: "AQA Maths", plannedMin: 45, state: "running" });
    expect(await say("start chess", T0 + MIN)).toBe("Maths is already running, sir. Finish that one first.");
    expect(await say("how long is left", T0 + 10 * MIN)).toBe("35 minutes left of Maths, sir.");
    expect(await say("pause", T0 + 20 * MIN)).toBe("Paused, sir. 20 minutes so far.");
    expect(await say("resume", T0 + 30 * MIN)).toBe("Running again, on Maths, sir.");
    expect(await say("stop the timer", T0 + 35 * MIN)).toBe("25 minutes of Maths, done, sir.");
    expect((await loadSessions(db)).sessions.map((s) => s.state)).toEqual(["finished"]);
  });

  it("scraps a session started by mistake, and won't finish one left on for hours", async () => {
    fresh();
    await say("start a pomodoro");
    expect(await say("undo that", T0 + MIN)).toBe("The session is scrapped, sir.");
    expect(await openSession(db)).toBeNull();
    await say("start chess", T0 + 2 * MIN);
    expect(await say("stop the timer", T0 + 300 * MIN)).toMatch(/over three hours, sir\. Finish it in Sanctuary/);
    expect(await openSession(db)).not.toBeNull();
  });

  it("taps the sleep button, and distrusts a forgotten one", async () => {
    fresh();
    expect(await say("I'm awake")).toMatch(/^The sleep button wasn't on, sir\./);
    expect((await askNexus(db, "I'm going to sleep", T0)).end).toBe(true);
    expect(sleeping(await loadHealth(db))?.from).toBe(T0);
    expect(await say("I'm awake", T0 + 15 * 60 * MIN)).toMatch(/too long to trust/);
    expect(await say("I'm awake", T0 + 8 * 60 * MIN)).toBe("Good morning, Daniel. You're marked as awake.");
    expect((await loadHealth(db)).log).toMatchObject([{ from: T0, to: T0 + 480 * MIN }]);
  });
});
