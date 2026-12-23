import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { blockTitle, foldActivities, londonInstant, SUBJECT_ACTIVITIES, subjectNamed } from "../../shared/src/chronos";
import { focusPieces } from "../../shared/src/focus-graphs";
import { newId } from "../../shared/src/ids";
import { nexusContext } from "../../shared/src/nexus/context";
import { planSchedule } from "../../shared/src/nexus";
import { createActivity, createBlock, deleteActivity, loadActivities, loadBlocks, loadTemplate, saveTemplateDay } from "../src/db/chronos";
import { openDb, type EntelechyDb } from "../src/db/db";
import { finishSession, loadSessions, setSubject, startSession } from "../src/db/timer";

const T0 = londonInstant("2027-01-12", 600);
const MIN = 60_000;
const [MATHS, FURTHER, CS] = SUBJECT_ACTIVITIES as [typeof SUBJECT_ACTIVITIES[number], typeof SUBJECT_ACTIVITIES[number], typeof SUBJECT_ACTIVITIES[number]];
let n = 0;
let db: EntelechyDb;
const fresh = () => (db = openDb(`subjects-${++n}`));
afterEach(() => db?.delete());
const own = (name: string) => createActivity(db, { name, colour: "#111111", kind: "other", defaultMin: 60 }, T0 - 1000);

describe("subjects are activities, and Dan's own short names are the same ones (D-089)", () => {
  it("knows whole names only", () => {
    expect(["FM", " m ", "cs", "Comp Sci", "further  maths"].map((x) => subjectNamed(x)?.name)).toEqual(["Further Maths", "Maths", "Computer Science", "Computer Science", "Further Maths"]);
    for (const x of ["Maths test", "Coursework", "Music", "", "Test"]) expect(subjectNamed(x)).toBeUndefined();
  });

  it("shows each subject once, even if his own was deleted", async () => {
    fresh();
    const fm = await own("FM");
    await own("M");
    await own("CS");
    await deleteActivity(db, fm, T0);
    const { active, all } = await loadActivities(db);
    for (const s of SUBJECT_ACTIVITIES) expect(active.filter((a) => a.name === s.name)).toEqual([s]);
    expect(active.some((a) => ["FM", "M", "CS"].includes(a.name))).toBe(false);
    expect(all.find((a) => a.id === fm)?.name).toBe("Further Maths");
  });

  it("keeps the time, and counts it as the subject", async () => {
    fresh();
    const fm = await own("FM");
    const id = await startSession(db, { now: T0, activityId: fm });
    await finishSession(db, id, T0 + 85 * MIN);
    const read = async () => (await loadSessions(db)).sessions[0]!;
    expect(await read()).toMatchObject({ activityId: FURTHER.id, subject: FURTHER.subject });
    const { all: activities } = await loadActivities(db);
    const pieces = focusPieces({ now: T0 + 90 * MIN, sessions: [await read()], activities, blocks: [] });
    expect(pieces).toMatchObject([{ subject: FURTHER.subject, kind: "Revision", focus: true, from: T0, to: T0 + 85 * MIN }]);
    const records = await db.records.toArray();
    expect(nexusContext(records, T0 + 90 * MIN).focus).toMatchObject([{ activity: "Further Maths", minutes: "85" }]);
    // A correction in the session log still wins, and can clear it.
    await setSubject(db, id, CS.subject);
    expect(await read()).toMatchObject({ activityId: CS.id, subject: CS.subject });
    // Two corrections in the same millisecond have no set order.
    await new Promise((r) => setTimeout(r, 2));
    await setSubject(db, id, null);
    expect(await read()).toMatchObject({ activityId: null, subject: null });
  });

  it("leaves a past paper's activity alone when it has a subject", async () => {
    fresh();
    const paper = foldActivities([]).active.find((a) => a.kind === "paper")!;
    const id = await startSession(db, { now: T0, activityId: paper.id });
    await setSubject(db, id, MATHS.subject);
    expect((await loadSessions(db)).sessions[0]).toMatchObject({ activityId: paper.id, subject: MATHS.subject });
  });

  it("reads plans and the routine the same way, without moving when they were planned", async () => {
    fresh();
    const m = await own("M");
    await createBlock(db, newId(T0), { activityId: m, subject: null, start: T0, end: T0 + 50 * MIN }, T0 - 500);
    const block = (await loadBlocks(db))[0]!;
    expect(block).toMatchObject({ activityId: MATHS.id, subject: MATHS.subject, plannedAt: T0 - 500 });
    expect(blockTitle(block)).toBe("Maths");
    await saveTemplateDay(db, 1, [{ start: 600, end: 650, title: "Revise", activityId: m, subject: null }]);
    expect((await loadTemplate(db))[1]).toMatchObject([{ activityId: MATHS.id, subject: MATHS.subject }]);
  });

  it("makes no new FM from a photo of a schedule", () => {
    fresh();
    const row = { key: "a", title: "FM", subject: null, day: "2027-01-13", start: "16:00", end: "17:00", check: "" };
    const plan = planSchedule([row], foldActivities([]).active, [], [], () => newId(T0));
    expect(plan.activities).toEqual([]);
    expect(plan.blocks[0]!.body).toMatchObject({ activityId: FURTHER.id, subject: FURTHER.subject });
  });
});
