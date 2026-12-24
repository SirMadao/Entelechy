import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACTIVITIES, londonInstant, SUBJECT_ACTIVITIES } from "../../shared/src/chronos";
import { newId } from "../../shared/src/ids";
import { parsePlans } from "../../shared/src/nexus";
import { loadAthena } from "../src/db/athena";
import { createActivity, createBlock, loadBlocks } from "../src/db/chronos";
import { openDb, type EntelechyDb } from "../src/db/db";
import { loadProgressionChoices } from "../src/db/progression";
import { openSession } from "../src/db/timer";
import { createTodo, loadTodos } from "../src/db/todos";
import { askNexus } from "../src/nexus/nexus";

// A Wednesday, 12:00 in London.
const today = "2027-01-13";
const at = (h: number, m = 0, day = today) => londonInstant(day, h * 60 + m);
const now = at(12);

describe("what a change to a plan is taken to mean", () => {
  const next = { name: "", day: null };
  it.each([
    ["move chess to 6", { ask: "block.move", of: { name: "chess", day: null }, day: null, minute: 1080 }],
    ["Move my maths to tomorrow at 4", { ask: "block.move", of: { name: "maths", day: null }, day: "2027-01-14", minute: 960 }],
    ["push my maths to half past four", { ask: "block.move", minute: 990 }],
    ["reschedule tomorrow's chess to Friday", { ask: "block.move", of: { name: "chess", day: "2027-01-14" }, day: "2027-01-15", minute: null }],
    ["push everything back by half an hour", { ask: "rest.shift", by: 30 }],
    ["Push the rest of my day back an hour.", { ask: "rest.shift", by: 60 }],
    ["push my next block back 20 minutes", { ask: "block.shift", of: next, by: 20 }],
    ["move chess half an hour later", { ask: "block.shift", of: { name: "chess", day: null }, by: 30 }],
    ["bring chess forward fifteen minutes", { ask: "block.shift", by: -15 }],
    ["cancel my chess tomorrow", { ask: "block.cancel", of: { name: "chess", day: "2027-01-14" } }],
    ["cancel my next block", { ask: "block.cancel", of: next }],
    ["start my next block", { ask: "block.start" }],
    ["rename eggs to milk", { ask: "todo.rename", title: "eggs", to: "Milk" }],
    ["take eggs off my list", { ask: "todo.remove", title: "eggs", sure: true }],
    ["move eggs to next week", { ask: "todo.move", title: "eggs", to: { list: "week", on: "2027-01-18" } }],
    ["Take a note: ask Mr Hill about proof", { ask: "note", text: "Ask Mr Hill about proof" }],
    ["note that the lab is shut on Friday", { ask: "note", text: "The lab is shut on Friday" }],
    ["what level am I", { ask: "level" }], ["how are my quests going?", { ask: "quests" }], ["what quests can I take", { ask: "offers" }],
    ["accept the deep work quest", { ask: "quest.accept", name: "deep work" }], ["what's on my revision plan", { ask: "plan" }], ["what do I have to redo", { ask: "redo" }],
  ])("%s", (said, want) => expect(parsePlans(said, now)).toMatchObject(want));

  // These belong to something else, or could mean two things.
  it.each(["cancel", "cancel that", "cancel the timer", "cancel tomorrow", "cancel everything", "push chess forward an hour", "move it to 6", "what level am I on in chess", "add a note to vectors saying hard",
    "open my notes", "what have I got tomorrow", "start a sanctuary timer", "start my workout", "done 20 push ups", "add eggs to my list", "what should I revise"])("leaves %s alone", (said) => expect(parsePlans(said, now)).toBeNull());
});

describe("changing plans in conversation", () => {
  let db: EntelechyDb;
  const sent = vi.fn(async () => Response.json({ events: [] }));
  const maths = SUBJECT_ACTIVITIES.find((a) => a.name === "Maths")!, fm = SUBJECT_ACTIVITIES.find((a) => a.name === "Further Maths")!;
  let chess = "";
  const say = async (said: string) => { vi.setSystemTime(Date.now() + 1000); return (await askNexus(db, said, Date.now())).reply; };
  const block = (activityId: string, start: number, min = 60, subject: string | null = null) => { const id = newId(); return createBlock(db, id, { activityId, subject, start, end: start + min * 60_000 }, now - 1000).then(() => id); };
  const times = async () => (await loadBlocks(db)).filter((b) => !b.deleted).map((b) => (b.start - now) / 60_000);
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now });
    db = openDb(`plans-${newId()}`); sent.mockClear(); vi.stubGlobal("fetch", sent);
    chess = ACTIVITIES.find((a) => a.name === "Chess")?.id ?? await createActivity(db, { name: "Chess", colour: "#51deff", kind: "other", defaultMin: 30 });
  });
  afterEach(async () => { expect(sent).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); await db.delete(); });

  it("moves, pushes back, cancels and undoes", async () => {
    await block(maths.id, at(14), 60, maths.subject!);
    await block(fm.id, at(16), 60, fm.subject!);
    await block(chess, at(18), 30);
    expect(await say("move my maths to 5")).toBe("Maths at 5, sir.");
    expect(await say("undo that")).toBe("Maths is back at 2, sir.");
    expect(await say("move my maths to half past three")).toBe("Maths at 3:30, sir. That overlaps Further Maths.");
    await say("undo that");
    expect(await say("push everything back half an hour")).toBe("Three blocks moved back, sir. The next starts at 2:30.");
    expect(await times()).toEqual([150, 270, 390]);
    await say("undo that");
    expect(await times()).toEqual([120, 240, 360]);
    expect(await say("cancel chess")).toBe("Chess at 6 is off your plan, sir.");
    expect(await times()).toEqual([120, 240]);
    expect(await say("undo that")).toBe("Chess is back on, sir.");
    expect(await times()).toEqual([120, 240, 360]);
    expect(await say("move chess to tomorrow at 4")).toBe("Chess tomorrow at 4, sir.");
    expect(await say("move further maths to 9am")).toMatch(/^That doesn't fit, sir/);
    expect(await say("cancel piano")).toBe("I can't find piano on your plan, sir.");
  });

  it("asks which when there are two", async () => {
    await block(chess, at(14), 30);
    await block(chess, at(18), 30);
    expect(await say("cancel chess")).toBe("Which one, sir: Chess at 2, or Chess at 6?");
    expect(await say("the second one")).toBe("Chess at 6 is off your plan, sir.");
    expect(await times()).toEqual([120]);
  });

  it("starts the next block for as long as it was planned", async () => {
    await block(maths.id, at(12, 10), 45, maths.subject!);
    expect(await say("start my next block")).toBe("Maths, 45 minutes, starting now, sir.");
    expect(await openSession(db)).toMatchObject({ subject: maths.subject, plannedMin: 45 });
  });

  it("moves, renames and removes to-dos", async () => {
    await createTodo(db, { title: "Eggs", list: "day", on: today }, now);
    const todo = async () => (await loadTodos(db)).map((t) => [t.title, t.on]);
    expect(await say("move eggs to tomorrow")).toBe("Eggs is on tomorrow's list now, sir.");
    await say("undo that");
    expect(await say("rename eggs to oat milk")).toBe("Oat milk, sir.");
    expect(await todo()).toEqual([["Oat milk", today]]);
    expect(await say("delete oat milk")).toBe("Oat milk is off the list, sir.");
    expect(await todo()).toEqual([]);
    expect(await say("undo that")).toBe("Oat milk is back on the list, sir.");
    expect(await todo()).toEqual([["Oat milk", today]]);
  });

  it("takes a note without reading it back or sending it", async () => {
    expect(await say("take a note: ask Mr Hill about proof")).toBe("Noted, sir. It's in Athena.");
    expect((await loadAthena(db)).entries).toMatchObject([{ type: "note", text: "Ask Mr Hill about proof" }]);
    await say("undo that");
    expect((await loadAthena(db)).entries).toEqual([]);
  });

  it("answers about level, quests, the plan and redo", async () => {
    expect(await say("what level am I")).toMatch(/^Level 1, sir, .+\. \d+ XP to the next\.$/);
    expect(await say("what quests can I take")).toMatch(/^On offer, sir: .+Which would you like\?$/);
    expect(await say("the first one")).toMatch(/accepted, sir\. .+ XP\.$/);
    expect((await loadProgressionChoices(db)).quests).toHaveLength(1);
    expect(await say("how are my quests going")).toMatch(/: 0 of \d+ /);
    expect(await say("what's on my revision plan")).toBe("There's no revision plan loaded, sir. You can add one in Academy.");
    expect(await say("what do I have to redo")).toBe("Nothing to redo, sir.");
  });
});
