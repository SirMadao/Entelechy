import { describe, expect, it } from "vitest";
import { ACTIVITIES, londonInstant } from "../src/chronos";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord } from "../src/records";
import { foldTemplate, missingActivities, parseWeekFile, planDay, resolveWeek, restOfWeek, slotClock, slotsProblem, studyMinutes, type Slot } from "../src/week-template";

const WED = "2027-04-14";
const DEV = newId(londonInstant(WED, 0));
const [REVISION, , CHESS] = ACTIVITIES as [typeof ACTIVITIES[number], unknown, typeof ACTIVITIES[number]];
const slot = (start: number, end: number, title = "Slot", activityId: string | null = null, subject: string | null = null): Slot => ({ start, end, title, activityId, subject });
const rec = (dow: number, slots: Slot[], createdAt: number): EntRecord<"template.day"> =>
  ({ id: newId(createdAt), kind: "template.day", ref: newId(createdAt), deviceId: DEV, createdAt, body: { dow, slots } });
const T = londonInstant(WED, 600);

describe("template records", () => {
  it("accepts ordered slots up to midnight and refuses the rest", () => {
    const ok = (body: unknown) => validateRecord({ ...rec(0, [], T), body }).ok;
    expect(ok({ dow: 0, slots: [slot(0, 60), slot(60, 1440, "Revise", REVISION.id, "AQA Maths")] })).toBe(true);
    expect(ok({ dow: 6, slots: [] })).toBe(true);
    expect(ok({ dow: 7, slots: [] })).toBe(false);
    expect(ok({ dow: 0, slots: "x" })).toBe(false);
    expect(ok({ dow: 0, slots: [slot(60, 60)] })).toBe(false);
    expect(ok({ dow: 0, slots: [slot(60, 1441)] })).toBe(false);
    expect(ok({ dow: 0, slots: [slot(60, 120), slot(90, 150)] })).toBe(false);
    expect(ok({ dow: 0, slots: [slot(60, 120, "")] })).toBe(false);
    expect(ok({ dow: 0, slots: [slot(60, 120, "A", "nope")] })).toBe(false);
    expect(ok({ dow: 0, slots: [slot(60, 120, "A", null, "Latin")] })).toBe(false);
    expect(ok({ dow: 0, slots: [{ ...slot(60, 120), extra: 1 }] })).toBe(false);
  });
  it("keeps the latest save of each day", () => {
    const week = foldTemplate([rec(2, [slot(1, 2, "New")], T + 5), rec(2, [slot(1, 2, "Old")], T), rec(4, [slot(3, 4, "Fri")], T)]);
    expect(week).toHaveLength(7);
    expect(week[2]![0]!.title).toBe("New");
    expect(week[4]![0]!.title).toBe("Fri");
    expect(week[0]).toEqual([]);
  });
});

describe("copying onto a real day", () => {
  const day = [slot(480, 540, "Breakfast"), slot(540, 590, "Maths", REVISION.id, "AQA Maths"), slot(660, 700, "Chess", CHESS.id), slot(720, 770, "Maths", REVISION.id, "AQA Maths")];
  it("makes blocks at London times, only for coming slots with an activity", () => {
    const { blocks, clashes } = planDay(day, WED, [], T);
    expect(clashes).toBe(0);
    expect(blocks.map((b) => b.start)).toEqual([londonInstant(WED, 660), londonInstant(WED, 720)]);
    expect(blocks[1]).toEqual({ activityId: REVISION.id, subject: "AQA Maths", start: londonInstant(WED, 720), end: londonInstant(WED, 770) });
  });
  it("works around what is there, so doing it twice adds nothing", () => {
    const first = planDay(day, WED, [{ start: londonInstant(WED, 690), end: londonInstant(WED, 720) }], T);
    expect(first).toMatchObject({ clashes: 1, blocks: [{ start: londonInstant(WED, 720) }] });
    expect(planDay(day, WED, planDay(day, WED, [], T).blocks, T)).toEqual({ blocks: [], clashes: 2 });
  });
  it("lists the days left in a week", () => {
    expect(restOfWeek(WED, WED)).toEqual([WED, "2027-04-15", "2027-04-16", "2027-04-17", "2027-04-18"]);
    expect(restOfWeek("2027-04-19", WED)).toHaveLength(7);
  });
  it("adds up study time and shows midnight as the end of the day", () => {
    expect(studyMinutes(day, ACTIVITIES)).toBe(100);
    expect(slotClock(1440)).toBe("24:00");
  });
});

describe("routine files", () => {
  const good = {
    format: "entelechy-week", version: 1,
    activities: [{ name: "Pottery", colour: "#5ee0a8", kind: "practice", defaultMin: 60 }],
    days: [{ dow: 0, slots: [{ start: "09:00", end: "09:50", title: "Maths", activity: "revision", subject: "AQA Maths" }, { start: "18:00", end: "19:00", title: "Kiln", activity: "Pottery" }, { start: "22:00", end: "24:00", title: "Sleep" }] }],
  };
  it("matches activities by name and makes the missing ones", () => {
    const file = parseWeekFile(JSON.stringify(good));
    expect(missingActivities(file, ACTIVITIES).map((a) => a.name)).toEqual(["Pottery"]);
    expect(() => resolveWeek(file, ACTIVITIES, ACTIVITIES)).toThrow("Pottery");
    const pottery = { id: newId(T), ...file.activities[0]! };
    const [monday] = resolveWeek(file, [...ACTIVITIES, pottery], [...ACTIVITIES, pottery]);
    expect(monday!.slots.map((s) => s.activityId)).toEqual([REVISION.id, pottery.id, null]);
    expect(validateRecord(rec(0, monday!.slots, T)).ok).toBe(true);
  });
  it("refuses a file with anything wrong in it", () => {
    const bad = (change: object) => () => parseWeekFile(JSON.stringify({ ...good, ...change }));
    expect(() => parseWeekFile("hello")).toThrow("not a routine file");
    expect(() => parseWeekFile("{}", "backup.json")).toThrow("backup.json is not a routine file");
    expect(bad({ format: "x" })).toThrow("not a routine file");
    expect(bad({ days: [...good.days, ...good.days] })).toThrow("bad day");
    expect(bad({ days: [{ dow: 0, slots: [{ start: "9am", end: "10:00", title: "A" }] }] })).toThrow("Monday");
    expect(bad({ days: [{ dow: 1, slots: [{ start: "09:00", end: "10:00", title: "A" }, { start: "09:30", end: "10:30", title: "B" }] }] })).toThrow("Tuesday: B (09:30) overlaps A");
    expect(slotsProblem([slot(1, 2, "x".repeat(61))])).toContain("60");
  });
});
