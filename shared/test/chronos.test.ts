import { describe, expect, it } from "vitest";
import { ACTIVITIES, addDays, blocksOnDay, calendarDraftUrl, foldBlocks, londonInstant, minuteOfDay, parseClock } from "../src/chronos";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";

const DEVICE = newId(1_800_000_000_000);
let clock = 1_800_000_000_000;
function rec<K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K]): EntRecord<K> {
  clock += 1000;
  return { id: newId(clock), kind, ref, deviceId: DEVICE, createdAt: clock, body };
}
const REVISION = ACTIVITIES[0]!.id;

describe("London times", () => {
  it("turns London clock times into instants, across the clock changes", () => {
    expect(new Date(londonInstant("2027-01-10", 18 * 60)).toISOString()).toBe("2027-01-10T18:00:00.000Z"); // GMT
    expect(new Date(londonInstant("2027-04-14", 18 * 60)).toISOString()).toBe("2027-04-14T17:00:00.000Z"); // BST
    expect(new Date(londonInstant("2027-03-28", 0)).toISOString()).toBe("2027-03-28T00:00:00.000Z"); // the day the clocks go forward
    expect(new Date(londonInstant("2027-03-28", 3 * 60)).toISOString()).toBe("2027-03-28T02:00:00.000Z");
    expect(minuteOfDay(Date.parse("2027-04-14T17:00:00Z"))).toBe(18 * 60);
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(parseClock("18:05")).toBe(1085);
    expect(parseClock("1805")).toBe(1085);
    expect(parseClock("9")).toBe(540);
    expect(parseClock("25:00")).toBeNull();
  });
});

describe("blocks", () => {
  const start = londonInstant("2027-04-14", 18 * 60);
  it("validates block records", () => {
    const id = newId(clock);
    expect(validateRecord(rec("block.create", id, { activityId: REVISION, subject: "AQA Maths", start, end: start + 50 * 60_000 })).ok).toBe(true);
    expect(validateRecord(rec("block.create", id, { activityId: REVISION, subject: "Art", start, end: start + 60_000 })).ok).toBe(false);
    // Any well-formed activity ID: Dan's own activities are records too.
    expect(validateRecord(rec("block.create", id, { activityId: newId(clock), subject: null, start, end: start + 60_000 })).ok).toBe(true);
    expect(validateRecord(rec("block.create", id, { activityId: "gym", subject: null, start, end: start + 60_000 })).ok).toBe(false);
    expect(validateRecord(rec("block.create", id, { activityId: REVISION, subject: null, start, end: start })).ok).toBe(false);
    expect(validateRecord(rec("block.create", id, { activityId: REVISION, subject: null, start, end: start + 24 * 3_600_000 })).ok).toBe(true);
    expect(validateRecord(rec("block.create", id, { activityId: REVISION, subject: null, start, end: start + 24 * 3_600_000 + 1 })).ok).toBe(false);
  });

  it("takes the latest edit, hides deleted blocks and finds a day's blocks", () => {
    const a = newId(clock);
    const b = newId(clock + 1);
    const recs: EntRecord[] = [
      rec("block.create", a, { activityId: REVISION, subject: null, start, end: start + 50 * 60_000 }),
      rec("block.edit", a, { activityId: REVISION, subject: "AQA Maths", start: start + 3_600_000, end: start + 110 * 60_000 }),
      rec("block.create", b, { activityId: REVISION, subject: null, start, end: start + 60_000 }),
      rec("block.delete", b, {}),
    ];
    const day = blocksOnDay(foldBlocks(recs), "2027-04-14");
    expect(day.map((x) => [x.id, x.subject, minuteOfDay(x.start)])).toEqual([[a, "AQA Maths", 19 * 60]]);
    expect(blocksOnDay(foldBlocks(recs), "2027-04-15")).toEqual([]);
  });

  it("makes a Google Calendar draft link", () => {
    const url = new URL(calendarDraftUrl({ id: "x", activityId: REVISION, subject: "AQA Maths", start, end: start + 50 * 60_000 }));
    expect(url.searchParams.get("text")).toBe("Revision · AQA Maths");
    expect(url.searchParams.get("dates")).toBe("20270414T170000Z/20270414T175000Z");
    expect(url.searchParams.get("details")).toContain("ref x");
  });
});

describe("Dan's own activities (R10)", async () => {
  const { foldActivities, ACTIVITIES } = await import("../src/chronos");
  const { validateRecord } = await import("../src/records");
  const dev = "00000000-0000-7000-8000-0000000000aa";
  const mk = (kind: string, ref: string, body: unknown, n: number, id = `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`) =>
    ({ id, kind, ref, deviceId: dev, createdAt: Date.UTC(2027, 0, 1) + n, body }) as never;
  const reading = "00000000-0000-7000-8000-000000000101";

  it("adds created ones after the built-ins and hides deleted ones, built-in or not", () => {
    const list = foldActivities([
      mk("activity.create", reading, { name: "Reading", colour: "#51deff", kind: "other", defaultMin: 30 }, 1),
      mk("activity.edit", reading, { name: "Reading club", colour: "#51deff", kind: "other", defaultMin: 45 }, 2),
      mk("activity.delete", ACTIVITIES[4]!.id, {}, 3),
    ]);
    expect(list.active.map((a) => a.name)).toEqual(["Revision", "Past paper", "Maths", "Further Maths", "Computer Science", "Chess", "Piano", "Morning stretch", "Night stretch", "Workout", "Reading", "Electronics", "Public speaking", "Philosophy", "Reading club"]);
    const twins = foldActivities([mk("activity.create", reading, { name: "reading", colour: "#51deff", kind: "other", defaultMin: 30 }, 1)]);
    expect(twins.active.filter((a) => a.name.toLowerCase() === "reading").map((a) => a.id)).toEqual([reading]);
    expect(list.all.map((a) => a.name)).toContain("Gym");
    const gone = foldActivities([mk("activity.create", reading, { name: "Reading", colour: "#51deff", kind: "other", defaultMin: 30 }, 1), mk("activity.delete", reading, {}, 2)]);
    expect(gone.active.some((a) => a.id === reading)).toBe(false);
    expect(gone.all.some((a) => a.id === reading)).toBe(true);
  });

  it("validates new activities", () => {
    const ok = { name: "Reading", colour: "#51deff", kind: "other", defaultMin: 30 };
    expect(validateRecord(mk("activity.create", reading, ok, 1)).ok).toBe(true);
    expect(validateRecord(mk("activity.create", reading, { ...ok, name: "  " }, 1)).ok).toBe(false);
    expect(validateRecord(mk("activity.create", reading, { ...ok, colour: "red" }, 1)).ok).toBe(false);
    expect(validateRecord(mk("activity.create", reading, { ...ok, kind: "nap" }, 1)).ok).toBe(false);
    for (const defaultMin of [1, 2, 10, 1440]) {
      expect(validateRecord(mk("activity.create", reading, { ...ok, defaultMin }, 1)).ok).toBe(true);
    }
    for (const defaultMin of [0, 1.5, 1441]) {
      expect(validateRecord(mk("activity.create", reading, { ...ok, defaultMin }, 1)).ok).toBe(false);
    }
    // A block may use an activity the server has never seen.
    const block = { activityId: reading, subject: null, start: Date.UTC(2027, 3, 14, 17), end: Date.UTC(2027, 3, 14, 18) };
    expect(validateRecord(mk("block.create", "00000000-0000-7000-8000-000000000201", block, 1)).ok).toBe(true);
  });
});

describe("clock-change days (review 006, S6)", () => {
  it("places a time by the London clock, not minutes since midnight", () => {
    for (const day of ["2027-03-28", "2027-10-31"]) expect(minuteOfDay(londonInstant(day, 600))).toBe(600);
  });
});
