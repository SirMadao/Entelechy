import { describe, expect, it } from "vitest";
import { londonInstant } from "../src/chronos";
import { foldAthlete } from "../src/athlete";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import {
  addToken, BUILT_IN_TESTS, foldSport, formatValue, formation, matchSummary, moveToken, personalBests, radar, seasonOf, STATS, testScore, testSummary,
  TOKEN_STYLE, withWorkouts, type MatchBody, type TestBody,
} from "../src/sport";

const at = (day: string, hour = 18) => londonInstant(day, hour * 60);
const T = at("2027-04-12");
const DEV = newId(T);
let n = 0;
const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], createdAt = T + n++): EntRecord<K> =>
  ({ id: newId(createdAt), kind, ref, deviceId: DEV, createdAt, body });
const test = (name: string) => BUILT_IN_TESTS.find((t) => t.name === name)!;
const sprint30 = test("30 m sprint");
const shots = test("Shots on target (of 10)");
const pushups = test("Max push-ups");
const match = (o: Partial<MatchBody> = {}): MatchBody => ({ at: T, opponent: "Rovers", minutes: 90, goals: 0, assists: 0, ...o });
const result = (testId: string, value: number, when = T) => rec("result.create", newId(when), { testId, at: when, value });

describe("records", () => {
  it("accepts well-formed records", () => {
    const ref = newId(T);
    const own: TestBody = { section: "football", name: "Crossbar challenge (of 10)", unit: "count", better: "higher", stat: "shooting", floor: 0, target: 5 };
    for (const r of [
      rec("sporttest.set", ref, own),
      rec("sporttest.set", ref, { section: "workouts", name: "Max chin-ups", unit: "count", better: "higher", stat: "pull", floor: 0, target: 15, exercise: "Chin-ups" }),
      rec("result.create", ref, { testId: sprint30.id, at: T, value: 4.62, note: "wet" }),
      rec("match.create", ref, match({ scoreFor: 3, scoreAgainst: 1, goals: 2, assists: 1, rating: 8, position: "LW" })),
      rec("match.edit", ref, match()),
      rec("board.set", ref, { name: "Corner", pitch: "half", tokens: [{ side: "team", x: 0.5, y: 0.1, label: "9" }, { side: "opponent", x: 0, y: 1 }, { side: "ball", x: 1, y: 0 }] }),
      rec("recovery.create", ref, { on: "2027-04-12", soreness: 3, note: "tight hamstring" }),
      rec("recovery.edit", ref, { on: "2027-04-12", energy: 4, note: "" }),
      rec("sport.delete", ref, {}),
    ]) expect(validateRecord(r), r.kind).toMatchObject({ ok: true });
  });

  it("rejects bad ones", () => {
    const ref = newId(T);
    const base: TestBody = { section: "football", name: "X", unit: "s", better: "lower", stat: "speed", floor: 5, target: 4 };
    const bad = [
      rec("sporttest.set", ref, { ...base, stat: "sprint" as never }),
      rec("sporttest.set", ref, { ...base, target: 6 }),
      rec("sporttest.set", ref, { ...base, exercise: "Push-ups" }),
      rec("sporttest.set", ref, { ...base, section: "tennis" as never }),
      rec("result.create", ref, { testId: sprint30.id, at: T, value: -1 }),
      rec("result.create", ref, { testId: "x", at: T, value: 1 }),
      rec("match.create", ref, match({ scoreFor: 2 })),
      rec("match.create", ref, match({ scoreFor: 1, scoreAgainst: 0, goals: 2 })),
      rec("match.create", ref, match({ rating: 11 })),
      rec("match.create", ref, match({ minutes: 200 })),
      rec("board.set", ref, { name: "B", pitch: "half", tokens: [{ side: "team", x: 1.2, y: 0 }] }),
      rec("board.set", ref, { name: "B", pitch: "half", tokens: [{ side: "ref" as never, x: 0, y: 0 }] }),
      rec("recovery.create", ref, { on: "2027-04-12", note: "" }),
      rec("recovery.create", ref, { on: "2027-04-12", soreness: 6, note: "x" }),
      rec("sport.delete", ref, { x: 1 } as never),
    ];
    for (const r of bad) expect(validateRecord(r).ok, JSON.stringify(r.body)).toBe(false);
  });

  it("every built-in test is valid and scores the right way round", () => {
    for (const t of BUILT_IN_TESTS) {
      const { id: _id, builtIn: _b, ...body } = t;
      expect(validateRecord(rec("sporttest.set", t.id, body)), t.name).toMatchObject({ ok: true });
    }
    expect(new Set(BUILT_IN_TESTS.map((t) => t.id)).size).toBe(BUILT_IN_TESTS.length);
    for (const [section, stats] of Object.entries(STATS)) {
      for (const s of stats) expect(BUILT_IN_TESTS.some((t) => t.section === section && t.stat === s.id), `${section} ${s.id}`).toBe(true);
    }
  });
});

describe("tests and results", () => {
  it("lets Dan edit or hide a built-in test and add his own", () => {
    const own = newId(T);
    const data = foldSport([
      rec("sporttest.set", sprint30.id, { ...sprint30, floor: 5.0 } as TestBody),
      rec("sport.delete", shots.id, {}),
      rec("sporttest.set", own, { section: "football", name: "Crossbar", unit: "count", better: "higher", stat: "shooting", floor: 0, target: 5 }),
      result(shots.id, 7),
      result(own, 2),
    ]);
    expect(data.tests.find((t) => t.id === sprint30.id)).toMatchObject({ floor: 5.0, builtIn: true });
    expect(data.tests.some((t) => t.id === shots.id)).toBe(false);
    expect(data.tests.at(-1)).toMatchObject({ id: own, builtIn: false });
    // Results of a hidden test drop out too.
    expect(data.results.map((r) => r.testId)).toEqual([own]);
  });

  it("keeps the latest edit of a result and drops deleted ones", () => {
    const a = newId(T);
    const b = newId(T + 1);
    const data = foldSport([
      rec("result.create", a, { testId: sprint30.id, at: T, value: 4.9 }, T),
      rec("result.edit", a, { testId: sprint30.id, at: T, value: 4.7 }, T + 10),
      rec("result.create", b, { testId: sprint30.id, at: T, value: 4.1 }, T + 2),
      rec("sport.delete", b, {}, T + 3),
    ]);
    expect(data.results.map((r) => r.value)).toEqual([4.7]);
  });

  it("scores floor as 0 and target as 100, clamped, for either direction", () => {
    expect(testScore(sprint30, 5.2)).toBe(0);
    expect(testScore(sprint30, 4.0)).toBe(100);
    expect(testScore(sprint30, 4.6)).toBe(50);
    expect(testScore(sprint30, 6)).toBe(0);
    expect(testScore(sprint30, 3.5)).toBe(100);
    expect(testScore(shots, 5.5)).toBe(50);
  });

  it("finds personal bests within the same test only", () => {
    const rs = foldSport([
      result(sprint30.id, 4.8, at("2027-03-01")),
      result(sprint30.id, 4.9, at("2027-03-08")),
      result(sprint30.id, 4.6, at("2027-03-15")),
      result(shots.id, 4, at("2027-03-15")),
      result(shots.id, 6, at("2027-03-22")),
    ]).results;
    const s = testSummary({ ...sprint30 }, rs);
    expect(s.best?.value).toBe(4.6);
    expect(s.latestIsBest).toBe(true);
    expect(personalBests([sprint30, shots], rs).map((r) => r.value)).toEqual([6, 4.6]);
    expect(personalBests([sprint30, shots], rs, "athletics")).toEqual([]);
  });

  it("fills workout tests from the workout log", () => {
    const w = newId(T);
    const records = [
      rec("workout.create", w, { at: T, title: "Home", exercises: [{ name: " push-ups", sets: [{ reps: 25 }, { reps: 35 }] }, { name: "Plank", sets: [{ reps: 0, seconds: 90 }] }] }),
      result(pushups.id, 30, T - 86_400_000),
    ];
    const data = foldSport(records);
    const all = withWorkouts(data, foldAthlete(records).workouts);
    expect(all.filter((r) => r.testId === pushups.id).map((r) => [r.value, r.workoutId ?? null])).toEqual([[30, null], [35, w]]);
    expect(all.find((r) => r.testId === test("Plank hold").id)?.value).toBe(90);
  });
});

describe("radar", () => {
  it("averages each stat's tests from the best result in the last 90 days, null when empty", () => {
    const data = foldSport([
      result(sprint30.id, 4.0, at("2026-12-01")), // too old for April
      result(sprint30.id, 4.6, at("2027-04-01")),
      result(sprint30.id, 4.9, at("2027-04-10")),
      result(test("10 m sprint").id, 1.65, at("2027-04-02")),
      result(shots.id, 9, at("2027-04-05")),
    ]);
    const r = radar("football", data.tests, data.results, T);
    const speed = r.axes.find((a) => a.stat === "speed")!;
    expect(speed.score).toBe(75); // mean of 50 (4.6) and 100 (1.65)
    expect(speed.from.map((f) => f.result.value).sort()).toEqual([1.65, 4.6]);
    expect(r.axes.find((a) => a.stat === "shooting")!.score).toBe(100);
    expect(r.axes.find((a) => a.stat === "stamina")!.score).toBeNull();
    expect(r.filled).toBe(2);
    expect(r.overall).toBe(88);
    expect(r.axes.map((a) => a.label)).toEqual(["Passing", "Shooting", "Dribbling", "Speed", "Stamina"]);
    // Earlier asOf for an overlay: only the December result counts.
    expect(radar("football", data.tests, data.results, at("2027-01-01")).axes.find((a) => a.stat === "speed")!.score).toBe(100);
    expect(radar("athletics", data.tests, data.results, T).overall).toBeNull();
  });
});

describe("matches", () => {
  it("totals a season", () => {
    const data = foldSport([
      rec("match.create", newId(T), match({ at: at("2026-09-05"), scoreFor: 3, scoreAgainst: 1, goals: 2, assists: 0, rating: 8 })),
      rec("match.create", newId(T), match({ at: at("2026-09-12"), scoreFor: 1, scoreAgainst: 1, goals: 0, assists: 1, minutes: 45 })),
      rec("match.create", newId(T), match({ at: at("2026-09-19"), scoreFor: 0, scoreAgainst: 2, rating: 5 })),
      rec("match.create", newId(T), match({ at: at("2026-09-26") })),
      rec("match.create", newId(T), match({ at: at("2026-07-01"), goals: 5 })),
    ]);
    const season = seasonOf("2026-12-17");
    expect(season).toEqual({ from: "2026-08-01", to: "2027-07-31", label: "2026/27" });
    expect(matchSummary(data.matches, season.from, season.to)).toEqual({
      played: 4, minutes: 315, goals: 2, assists: 1, won: 1, drawn: 1, lost: 1, contributionsPer90: 0.9, averageRating: 6.5,
    });
  });
});

describe("tactics board", () => {
  it("draws teammates as blue squares and opponents as red squares", () => {
    expect(TOKEN_STYLE.team).toMatchObject({ shape: "square", colour: "#3b82f6" });
    expect(TOKEN_STYLE.opponent).toMatchObject({ shape: "square", colour: "#ef4444" });
  });

  it("keeps the latest save of each board, newest first", () => {
    const a = newId(T);
    const b = newId(T + 1);
    const boards = foldSport([
      rec("board.set", a, { name: "Old", pitch: "full", tokens: [] }, T),
      rec("board.set", b, { name: "Corner", pitch: "half", tokens: [] }, T + 1),
      rec("board.set", a, { name: "Press", pitch: "full", tokens: formation("4-3-3", "team") }, T + 2),
    ]).boards;
    expect(boards.map((x) => x.name)).toEqual(["Press", "Corner"]);
  });

  it("moves tokens on the pitch only and adds new ones", () => {
    let b = { name: "B", pitch: "half" as const, tokens: [{ side: "team" as const, x: 0.95, y: 0.5 }] };
    b = moveToken(b, 0, 0.1, -0.2);
    expect(b.tokens[0]).toMatchObject({ x: 1, y: 0.3 });
    b = addToken(b, "opponent", "9");
    expect(b.tokens[1]).toMatchObject({ side: "opponent", label: "9" });
  });

  it("lays out eleven players, opponents mirrored", () => {
    for (const shape of ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2"] as const) {
      const team = formation(shape, "team");
      expect(team).toHaveLength(11);
      expect(team.every((t) => t.x >= 0 && t.x <= 1 && t.y >= 0.5)).toBe(true);
      expect(formation(shape, "opponent").every((t) => t.y <= 0.5)).toBe(true);
    }
  });
});

describe("formatValue", () => {
  it("reads times and distances", () => {
    expect(formatValue(11.4, "s")).toBe("11.40");
    expect(formatValue(245.3, "s")).toBe("4:05.3");
    expect(formatValue(1052, "s")).toBe("17:32");
    expect(formatValue(119.97, "s")).toBe("2:00.0");
    expect(formatValue(5.82, "m")).toBe("5.82 m");
    expect(formatValue(35, "count")).toBe("35");
  });
});

describe("XP (D-057)", () => {
  it("pays 30 per match up to two a day and 10 once for a day with test results", async () => {
    const { athleteGains } = await import("../src/athlete");
    const { sportEvents } = await import("../src/sport");
    const records = [
      ...[1, 2, 3].map((i) => rec("match.create", newId(T + i), match({ at: T + i }))),
      result(sprint30.id, 4.6, T),
      result(shots.id, 6, T + 5),
      result(shots.id, 7, at("2027-04-13")),
    ];
    const gains = athleteGains(sportEvents(foldSport(records)));
    expect(gains.map((g) => g.xp).reduce((a, b) => a + b, 0)).toBe(30 * 2 + 10 + 10);
  });
});

describe("Athlete quests, titles and achievements (D-058)", () => {
  it("counts every match and test days once", async () => {
    const { athleteAmounts } = await import("../src/progression/facts");
    const { QUEST_INFO, QUEST_KINDS } = await import("../src/progression/quest-kinds");
    const ev = [
      { id: "a", kind: "match" as const, at: T }, { id: "b", kind: "match" as const, at: T + 1 },
      { id: "c", kind: "test" as const, at: T }, { id: "d", kind: "test" as const, at: T + 2 },
    ];
    expect(athleteAmounts(ev, "match")).toHaveLength(2);
    expect(athleteAmounts(ev, "test")).toHaveLength(1);
    expect(QUEST_KINDS).toContain("match");
    expect(QUEST_INFO.match.text(2)).toBe("Play 2 football matches this week");
  });
});
