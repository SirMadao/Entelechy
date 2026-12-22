import { describe, expect, it } from "vitest";
import {
  athleteEvents, athleteGains, athleteToday, DEFAULT_ROUTINES, exerciseNames, foldAthlete, foldRoutines, lastNumbers, routineAt, streak,
  STRETCH_XP, WORKOUT_XP, type WorkoutBody,
} from "../src/athlete";
import { londonInstant } from "../src/chronos";
import { newId } from "../src/ids";
import { progression } from "../src/progression";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { xpTotals } from "../src/xp";

// Monday 12 April 2027, London (BST).
const at = (day: string, hour = 8) => londonInstant(day, hour * 60);
const T = at("2027-04-12");
const DEV = newId(T);
let n = 0;
const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], createdAt = T + n++): EntRecord<K> =>
  ({ id: newId(createdAt), kind, ref, deviceId: DEV, createdAt, body });
const workout = (when: number, exercises: WorkoutBody["exercises"], title = "Home"): WorkoutBody => ({ at: when, title, exercises });
const pushups = (...reps: number[]) => ({ name: "Push-ups", sets: reps.map((r) => ({ reps: r })) });

describe("Athlete records", () => {
  it("accepts well-formed records", () => {
    const ref = newId(T);
    for (const r of [
      rec("routine.set", ref, { kind: "morning", moves: [{ name: "Cat-cow", seconds: 45 }] }),
      rec("stretch.done", ref, { kind: "night", at: T }),
      rec("workout.create", ref, workout(T, [pushups(20, 15), { name: "Plank", sets: [{ reps: 0, seconds: 60 }] }, { name: "Squat", sets: [{ reps: 10, kg: 12.5 }] }])),
      rec("workout.edit", ref, { ...workout(T, [pushups(20)]), minutes: 30 }),
      rec("athlete.delete", ref, {}),
    ]) expect(validateRecord(r)).toMatchObject({ ok: true });
  });

  it("rejects bad ones", () => {
    const ref = newId(T);
    const bad = [
      rec("routine.set", ref, { kind: "noon" as "morning", moves: [{ name: "x", seconds: 30 }] }),
      rec("routine.set", ref, { kind: "morning", moves: [] }),
      rec("routine.set", ref, { kind: "morning", moves: [{ name: "x", seconds: 2 }] }),
      rec("routine.set", ref, { kind: "morning", moves: [{ name: " x", seconds: 30 }] }),
      rec("stretch.done", ref, { kind: "morning", at: 5 }),
      rec("workout.create", ref, workout(T, [])),
      rec("workout.create", ref, workout(T, [{ name: "", sets: [{ reps: 5 }] }])),
      rec("workout.create", ref, workout(T, [pushups(1.5)])),
      rec("workout.create", ref, workout(T, [{ name: "Plank", sets: [{ reps: 0 }] }])),
      rec("workout.create", ref, workout(T, [{ name: "Squat", sets: [{ reps: 5, kg: -1 }] }])),
      { ...rec("workout.create", ref, workout(T, [pushups(5)])), body: { ...workout(T, [pushups(5)]), extra: 1 } },
      rec("athlete.delete", ref, { x: 1 } as never),
    ];
    for (const r of bad) expect(validateRecord(r).ok, JSON.stringify(r.body)).toBe(false);
  });
});

describe("routines", () => {
  it("uses the starter until Dan sets his own, then the latest per kind", () => {
    expect(foldRoutines([]).morning).toMatchObject({ custom: false, moves: DEFAULT_ROUTINES.morning });
    const r = foldRoutines([
      rec("routine.set", newId(T), { kind: "morning", moves: [{ name: "Old", seconds: 30 }] }, T),
      rec("routine.set", newId(T), { kind: "morning", moves: [{ name: "New", seconds: 40 }] }, T + 5),
    ]);
    expect(r.morning).toEqual({ kind: "morning", custom: true, moves: [{ name: "New", seconds: 40 }] });
    expect(r.night.custom).toBe(false);
  });

  it("says which move is running and how long is left", () => {
    const moves = [{ name: "A", seconds: 30 }, { name: "B", seconds: 10 }];
    expect(routineAt(moves, 0)).toEqual({ index: 0, secondsLeft: 30, progress: 0, done: false });
    expect(routineAt(moves, 29_500)).toMatchObject({ index: 0, secondsLeft: 1 });
    expect(routineAt(moves, 30_000)).toMatchObject({ index: 1, secondsLeft: 10, progress: 0.75 });
    expect(routineAt(moves, 45_000)).toEqual({ index: 2, secondsLeft: 0, progress: 1, done: true });
  });
});

describe("workout log", () => {
  const a = newId(T), b = newId(T + 1), c = newId(T + 2);
  const records = [
    rec("workout.create", a, workout(at("2027-04-05"), [pushups(15, 12)])),
    rec("workout.create", b, workout(at("2027-04-08"), [pushups(18, 14, 18), { name: "squats", sets: [{ reps: 20 }] }])),
    rec("workout.edit", b, workout(at("2027-04-08"), [pushups(18, 14, 20), { name: "Squats", sets: [{ reps: 20 }] }])),
    rec("workout.create", c, workout(at("2027-04-10"), [pushups(25)])),
    rec("athlete.delete", c, {}),
  ];
  const log = foldAthlete(records);

  it("keeps the latest edit and leaves deleted workouts out", () => {
    expect(log.workouts.map((w) => w.id)).toEqual([a, b]);
    expect(log.workouts[1]!.exercises[0]!.sets.map((s) => s.reps)).toEqual([18, 14, 20]);
  });

  it("shows the last numbers for an exercise, matching names loosely", () => {
    expect(lastNumbers(log.workouts, " push-UPS ")).toMatchObject({ workoutId: b, best: { reps: 20 } });
    expect(lastNumbers(log.workouts, "Push-ups", at("2027-04-08"))).toMatchObject({ workoutId: a, best: { reps: 15 } });
    expect(lastNumbers(log.workouts, "Push-ups", Infinity, b)?.workoutId).toBe(a);
    expect(lastNumbers(log.workouts, "Pull-ups")).toBeNull();
    expect(exerciseNames(log.workouts)).toEqual(["Push-ups", "Squats"]);
  });
});

describe("streaks", () => {
  const ev = (kind: "morning" | "night" | "workout", day: string, hour = 8) => ({ id: newId(at(day, hour)), kind, at: at(day, hour) });
  const events = [
    ev("morning", "2027-04-01"), ev("morning", "2027-04-02"),
    ev("morning", "2027-04-09"), ev("morning", "2027-04-10"), ev("morning", "2027-04-11"), ev("morning", "2027-04-11", 9),
    ev("workout", "2027-03-24"), ev("workout", "2027-03-30"), ev("workout", "2027-04-07"), ev("workout", "2027-04-08"),
  ];

  it("counts stretch days in a row, alive until today is missed", () => {
    expect(streak(events, "morning", "2027-04-11")).toEqual({ kind: "morning", unit: "day", current: 3, best: 3, doneNow: true });
    expect(streak(events, "morning", "2027-04-12")).toMatchObject({ current: 3, doneNow: false });
    expect(streak(events, "morning", "2027-04-13")).toMatchObject({ current: 0, best: 3 });
    expect(streak(events, "night", "2027-04-12")).toMatchObject({ current: 0, best: 0 });
  });

  it("counts workout weeks in a row", () => {
    expect(streak(events, "workout", "2027-04-12")).toEqual({ kind: "workout", unit: "week", current: 3, best: 3, doneNow: false });
    expect(streak(events, "workout", "2027-04-20").current).toBe(0);
  });
});

describe("Athlete XP (D-055)", () => {
  it("pays each stretch once a day and up to two workouts a day", () => {
    const e = (kind: "morning" | "night" | "workout", hour: number) => ({ id: newId(at("2027-04-12", hour)), kind, at: at("2027-04-12", hour) });
    const gains = athleteGains([e("morning", 7), e("morning", 8), e("night", 22), e("workout", 10), e("workout", 15), e("workout", 18)]);
    expect(gains.map((g) => g.xp)).toEqual([STRETCH_XP, WORKOUT_XP, WORKOUT_XP, STRETCH_XP]);
    expect(gains.every((g) => g.source === "athlete")).toBe(true);
  });

  it("counts towards the level through progression, and a delete takes it back", () => {
    const w = newId(T);
    const base = { sessions: [], papers: [], attempts: [], blocks: [], quests: [], exams: [], worn: null, now: at("2027-04-12", 20) };
    const logged = [rec("workout.create", w, workout(at("2027-04-12", 9), [pushups(20)])), rec("stretch.done", newId(T), { kind: "morning", at: at("2027-04-12", 7) })];
    const p = progression({ ...base, athlete: athleteEvents(foldAthlete(logged)) });
    expect(p.total).toBe(WORKOUT_XP + STRETCH_XP);
    expect(xpTotals([], new Map(), [], [], p.ledger.filter((g) => g.source === "athlete")).athlete).toBe(40);
    expect(p.achievements.find((a) => a.id === "first-workout")?.earnedAt).toBe(at("2027-04-12", 9));
    const undone = progression({ ...base, athlete: athleteEvents(foldAthlete([...logged, rec("athlete.delete", w, {})])) });
    expect(undone.total).toBe(STRETCH_XP);
  });

  it("does not count a workout with no sets", () => {
    const log = foldAthlete([rec("workout.create", newId(T), workout(T, [{ name: "Push-ups", sets: [] }]))]);
    expect(log.workouts).toHaveLength(1);
    expect(athleteEvents(log)).toEqual([]);
  });
});

describe("today", () => {
  it("says what is done today", () => {
    const log = foldAthlete([
      rec("stretch.done", newId(T), { kind: "morning", at: at("2027-04-12", 7) }),
      rec("workout.create", newId(T), workout(at("2027-04-12", 17), [pushups(10)])),
    ]);
    const t = athleteToday(foldRoutines([]), log, "2027-04-12");
    expect(t.morning).toMatchObject({ done: true, minutes: 10, streak: { current: 1 } });
    expect(t.night.done).toBe(false);
    expect(t.workouts).toHaveLength(1);
    expect(t.workoutStreak).toMatchObject({ current: 1, doneNow: true });
  });
});
