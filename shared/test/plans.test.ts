import { describe, expect, it } from "vitest";
import { MAX_EXERCISE_NAME, MAX_MOVE_NAME, MAX_SETS, MOVE_SECONDS, type Workout, type WorkoutSet } from "../src/athlete";
import { londonInstant } from "../src/chronos";
import { HYBRID_STRETCHES, ROTATION, SESSIONS, session, targetFor, weekPlan } from "../src/plans";
import { BUILT_IN_TESTS } from "../src/sport";

// Wednesday 14 April 2027, London.
const at = (day: string, hour = 17) => londonInstant(day, hour * 60);
let n = 0;
const w = (day: string, title: string, exercises: Workout["exercises"] = [{ name: "Push-ups", sets: [{ reps: 10 }] }]): Workout =>
  ({ id: `w${n++}`, at: at(day), title, exercises });
const titled = (id: string) => session(id)!.title;

describe("sessions", () => {
  it("fit the workout log's limits and every rotation names a real session", () => {
    for (const s of SESSIONS) {
      expect(s.title.length).toBeLessThanOrEqual(60);
      for (const e of s.exercises) {
        expect(e.name.length).toBeLessThanOrEqual(MAX_EXERCISE_NAME);
        expect(Math.max(e.sets, e.maxSets ?? 0)).toBeLessThanOrEqual(MAX_SETS);
        expect(e.reps ?? e.seconds).toBeDefined();
      }
    }
    for (const ids of Object.values(ROTATION)) for (const id of ids) expect(session(id)).toBeDefined();
  });

  it("use the names the built-in workout tests read from the log", () => {
    const names = new Set(SESSIONS.flatMap((s) => s.exercises.map((e) => e.name)));
    for (const name of ["Push-ups", "Pull-ups", "Inverted rows", "Dips", "Plank"]) {
      expect(names.has(name)).toBe(true);
      expect(BUILT_IN_TESTS.some((t) => t.exercise === name)).toBe(true);
    }
  });

  it("stretch presets are valid routines", () => {
    for (const moves of Object.values(HYBRID_STRETCHES)) {
      for (const m of moves) {
        expect(m.name.length).toBeLessThanOrEqual(MAX_MOVE_NAME);
        expect(m.seconds).toBeGreaterThanOrEqual(MOVE_SECONDS.min);
        expect(m.seconds).toBeLessThanOrEqual(MOVE_SECONDS.max);
      }
    }
  });
});

describe("weekPlan", () => {
  const today = "2027-04-14";

  it("suggests the first open session and ticks off ones logged this week by title", () => {
    const plan = weekPlan([w("2027-04-12", titled("strength-a")), w("2027-04-05", titled("speed"))], today);
    expect(plan.slots.map((s) => s.done)).toEqual([true, false, false, false, false]);
    expect(plan.next?.id).toBe("speed");
  });

  it("holds speed back the day after a hard session or a match", () => {
    const afterStrength = weekPlan([w("2027-04-13", titled("strength-a"))], today);
    expect(afterStrength.next?.id).toBe("aerobic");
    expect(afterStrength.reason).toMatch(/fresh legs/);
    const afterMatch = weekPlan([w("2027-04-12", titled("strength-a"))], today, "normal", ["2027-04-13"]);
    expect(afterMatch.next?.id).toBe("aerobic");
  });

  it("suggests nothing on a match day, after today's session, or once the week is done", () => {
    expect(weekPlan([], today, "normal", [today]).next).toBeNull();
    expect(weekPlan([w(today, titled("aerobic"))], today).next).toBeNull();
    const done = weekPlan([w("2027-04-12", titled("minimum")), w("2027-04-12", titled("aerobic")), w("2027-04-13", titled("minimum"))], today, "exam");
    expect(done.slots.every((s) => s.done)).toBe(true);
    expect(done.next).toBeNull();
  });

  it("counts one workout for one slot when a session appears twice", () => {
    const plan = weekPlan([w("2027-04-12", titled("minimum"))], today, "exam");
    expect(plan.slots.map((s) => s.done)).toEqual([true, false, false]);
  });
});

describe("targetFor", () => {
  const pushups = session("strength-a")!.exercises.find((e) => e.name === "Push-ups")!;
  const log = (...sets: WorkoutSet[]) => [w("2027-04-12", "Any", [{ name: "push-ups", sets }])];

  it("shows the plan when there is no history", () => {
    expect(targetFor(pushups, [])).toMatchObject({ sets: 3, levelUp: false, text: expect.stringContaining("3 × 8–20 reps") });
  });

  it("aims one rep past the weakest set", () => {
    const t = targetFor(pushups, log({ reps: 15 }, { reps: 12 }, { reps: 10 }));
    expect(t.text).toContain("last 15/12/10");
    expect(t.text).toContain("aim 11 reps on every set");
    expect(t.levelUp).toBe(false);
  });

  it("levels up once every set hits the top of the range", () => {
    const t = targetFor(pushups, log({ reps: 20 }, { reps: 21 }, { reps: 20 }));
    expect(t.levelUp).toBe(true);
    expect(t.text).toContain("Raise your feet");
  });

  it("asks for full sets when fewer were done", () => {
    expect(targetFor(pushups, log({ reps: 20 })).text).toContain("aim 3 full sets");
  });

  it("progresses holds in 5 s steps and interval sets one at a time", () => {
    const plank = session("minimum")!.exercises.find((e) => e.name === "Plank")!;
    expect(targetFor(plank, [w("2027-04-12", "x", [{ name: "Plank", sets: [{ reps: 0, seconds: 40 }, { reps: 0, seconds: 35 }] }])]).text).toContain("aim 40 s");
    const intervals = session("engine")!.exercises[0]!;
    const six = Array.from({ length: 6 }, () => ({ reps: 0, seconds: 60 }));
    expect(targetFor(intervals, [w("2027-04-12", "x", [{ name: intervals.name, sets: six }])]).sets).toBe(7);
    const ten = Array.from({ length: 10 }, () => ({ reps: 0, seconds: 60 }));
    expect(targetFor(intervals, [w("2027-04-12", "x", [{ name: intervals.name, sets: ten }])])).toMatchObject({ sets: 10, levelUp: true });
  });
});
