import { describe, expect, it } from "vitest";
import { londonInstant } from "../src/chronos";
import { weekHours, type Piece } from "../src/focus-graphs";
import { foldHealth, HEALTH_DEVICE, mergeNight, readDate, readSamples, sleeping, sleepTimes, type HealthBodies } from "../src/health";
import { newId } from "../src/ids";
import { nexusContext } from "../src/nexus/context";
import { validateRecord, type EntRecord } from "../src/records";

// Every figure here is made up.
const at = (day: string, h: number, m = 0) => londonInstant(day, h * 60 + m);
const NOW = at("2027-01-13", 12);
const H = 3_600_000;
const rec = <K extends keyof HealthBodies>(kind: K, body: HealthBodies[K], createdAt = NOW) => { const id = newId(createdAt); return { id, kind, ref: id, deviceId: HEALTH_DEVICE, createdAt, body } as EntRecord; };

describe("dates from Shortcuts", () => {
  it("reads the phone's own styles as London time", () => {
    const t = at("2027-01-12", 23, 5);
    for (const s of ["12 Jan 2027 at 23:05", "12 January 2027 at 11:05\u202fpm", "Tue, 12 Jan 2027, 23:05:40", "Jan 12, 2027 at 11:05 PM", "12/01/2027, 23:05", "2027-01-12T23:05:00Z", "2027-01-13T00:05:00+01:00", "2027-01-12 23:05"]) expect([s, readDate(s)]).toEqual([s, t]);
    expect(readDate("12 Jul 2027 at 12:10 am")).toBe(Date.UTC(2027, 6, 11, 23, 10));
    expect(readDate("12 Sept 2027")).toBe(at("2027-09-12", 0));
  });
  it("refuses what isn't a date", () => {
    for (const s of ["", "31 Feb 2027 at 10:00", "Start Date", "12 Foo 2027", "2027-13-01", "12 Jan 2027 at 25:00"]) expect([s, readDate(s)]).toEqual([s, null]);
  });
});

describe("samples", () => {
  it("files a night under the morning, however the lines were joined", () => {
    const lines = ["sleep | 11 Jan 2027 at 23:00 | 12 Jan 2027 at 01:00 | Core", "sleep | 12 Jan 2027 at 01:00 | 12 Jan 2027 at 02:00 | Deep", "sleep | 12 Jan 2027 at 02:00 | 12 Jan 2027 at 02:00 | Awake", "sleep | 11 Jan 2027 at 22:50 | 12 Jan 2027 at 07:00 | In Bed"];
    for (const join of ["\n", " ", ","]) {
      const s = readSamples(lines.map((l) => (join === "," ? l.replace(/$/, " ") : l)).join(join === "," ? "" : join), NOW);
      expect(s.unread).toBe(0);
      expect([...s.nights.keys()]).toEqual(["2027-01-12"]);
      expect(s.nights.get("2027-01-12")!.map((p) => p.stage)).toEqual(["bed", "core", "deep"]);
    }
  });
  it("adds up steps, drops the cut-off first day, and averages heart rate", () => {
    const s = readSamples("steps | 11 Jan 2027 at 00:00 | 900\nsteps | 12 Jan 2027 at 00:00 | 8,000 count\nsteps | 12 Jan 2027 at 09:00 | 100.4\nheart | 12 Jan 2027 at 09:00 | 60\nheart | 12 Jan 2027 at 19:00 | 63 count/min", NOW);
    expect([...s.steps]).toEqual([["2027-01-12", 8100]]);
    expect([...s.pulse]).toEqual([["2027-01-12", 62]]);
    expect(s.unread).toBe(0);
  });
  it("counts lines it can't read, including ones from the future", () => {
    expect(readSamples("hello\nsteps | Start Date | Value\nsteps | 1 Feb 2027 at 00:00 | 5\nheart | 12 Jan 2027 at 09:00 | 900", NOW).unread).toBe(4);
  });
  it("keeps the start of a night the Shortcut's window cut off", () => {
    const p = (a: number, b: number, stage: "core" | "deep") => ({ from: at("2027-01-12", a), to: at("2027-01-12", b), stage });
    expect(mergeNight([p(0, 2, "core"), p(2, 3, "deep")], [p(2, 4, "deep"), p(4, 7, "core")])).toEqual([p(0, 2, "core"), p(2, 4, "deep"), p(4, 7, "core")]);
  });
});

describe("health in the app", () => {
  const parts = [{ from: at("2027-01-11", 22), to: at("2027-01-12", 8), stage: "bed" as const }, { from: at("2027-01-11", 23), to: at("2027-01-12", 3), stage: "core" as const }, { from: at("2027-01-12", 2), to: at("2027-01-12", 7), stage: "asleep" as const }];
  it("counts overlapping sleep once, and time in bed only when that is all there is", () => {
    const h = foldHealth([rec("health.sleep", { on: "2027-01-12", parts: [parts[0]!] }, NOW - 1), rec("health.sleep", { on: "2027-01-12", parts }), rec("health.sleep", { on: "2027-01-13", parts: [{ from: at("2027-01-13", 0), to: at("2027-01-13", 6), stage: "bed" }] })]);
    expect(h.nights.map((n) => [n.on, n.ms / H, n.bedOnly])).toEqual([["2027-01-12", 8, false], ["2027-01-13", 6, true]]);
    // An hour of timed work inside the night is work, not sleep.
    const piece = { sessionId: "a", day: "2027-01-11", from: at("2027-01-11", 23), to: at("2027-01-12", 0), subject: "x", kind: "Revision", focus: true } as Piece;
    const w = weekHours([piece], "2027-01-11", "kind", NOW, h.nights);
    expect([w.tracked / H, w.sleep / H, w.bed / H]).toEqual([1, 7, 6]);
    expect(w.tracked + w.sleep + w.bed + w.untracked + w.left).toBe(w.total);
  });
  it("checks records and keeps them from Nexus", () => {
    const good = rec("health.sleep", { on: "2027-01-12", parts });
    expect(validateRecord(good).ok).toBe(true);
    expect(validateRecord({ ...good, body: { on: "2027-01-12", parts: [] } }).ok).toBe(false);
    expect(validateRecord(rec("health.steps", { on: "2027-01-12", steps: 1.5 })).ok).toBe(false);
    expect(validateRecord(rec("health.pulse", { on: "2027-01-12", bpm: 400 })).ok).toBe(false);
    const all = [good, rec("health.steps", { on: "2027-01-12", steps: 4321 }), rec("health.pulse", { on: "2027-01-12", bpm: 61 })];
    expect(nexusContext(all, NOW)).toEqual(nexusContext([], NOW));
  });
});

describe("the sleep button", () => {
  const log = (ref: string, from: number, to: number | null, createdAt: number) => ({ ...rec("sleep.log", { from, to }, createdAt), ref });
  it("uses the latest version of each sleep, and prefers Dan's log to the phone's", () => {
    const [a, b, c] = [newId(1), newId(2), newId(3)];
    const slept = at("2027-01-11", 23);
    const h = foldHealth([
      rec("health.sleep", { on: "2027-01-12", parts: [{ from: slept, to: at("2027-01-12", 9), stage: "asleep" }] }),
      log(a, slept, null, slept), log(a, slept, at("2027-01-12", 7), at("2027-01-12", 7)),
      log(b, at("2027-01-12", 14), at("2027-01-12", 15), at("2027-01-12", 15)),
      log(c, at("2027-01-10", 23), at("2027-01-11", 7), at("2027-01-11", 7)), { ...rec("sleep.delete", {}), ref: c },
    ]);
    expect(h.nights.map((n) => [n.on, n.ms / H])).toEqual([["2027-01-12", 9]]); // the night and a nap
    expect(sleeping(h)).toBeNull();
    const open = foldHealth([log(a, slept, null, slept)]);
    expect(sleeping(open)?.id).toBe(a);
    expect(open.nights).toEqual([]);
  });
  it("works out which evening a typed bedtime was", () => {
    const span = (from: number, to: number, on = "2027-01-12") => sleepTimes(on, from * 60, to * 60);
    expect(span(23, 7)).toEqual({ from: at("2027-01-11", 23), to: at("2027-01-12", 7) });
    expect(span(1, 9)).toEqual({ from: at("2027-01-12", 1), to: at("2027-01-12", 9) });
    // The clocks go forward that night, so it is an hour shorter.
    const s = span(23, 7, "2027-03-28");
    expect((s.to - s.from) / H).toBe(7);
  });
  it("checks its records", () => {
    const t = at("2027-01-12", 1);
    expect(validateRecord(log(newId(1), t, null, t)).ok).toBe(true);
    for (const to of [t, t - 1, t + 25 * H]) expect(validateRecord(log(newId(1), t, to, t)).ok).toBe(false);
    expect(nexusContext([log(newId(1), t, t + H, t)], NOW)).toEqual(nexusContext([], NOW));
  });
});
