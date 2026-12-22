import { describe, expect, it } from "vitest";
import { MAX_EXERCISE_NAME, MAX_MOVE_NAME, MAX_SETS, MOVE_SECONDS, type Workout, type WorkoutSet } from "../src/athlete";
import { londonInstant } from "../src/chronos";
import { DEFAULT_ROUTINES, ROUTINES_RESET_AT, foldRoutines } from "../src/athlete";
import { newId } from "../src/ids";
import { ROTATION, SCHEDULE, SESSIONS, session, targetFor, weekPlan } from "../src/plans";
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

  it("recommended routines are valid and replace routines saved before the reset", () => {
    for (const moves of Object.values(DEFAULT_ROUTINES)) {
      for (const m of moves) {
        expect(m.name.length).toBeLessThanOrEqual(MAX_MOVE_NAME);
        expect(m.seconds).toBeGreaterThanOrEqual(MOVE_SECONDS.min);
        expect(m.seconds).toBeLessThanOrEqual(MOVE_SECONDS.max);
      }
    }
    const set = (createdAt: number) => ({ id: newId(createdAt), kind: "routine.set" as const, ref: newId(createdAt), deviceId: "d", createdAt, body: { kind: "morning" as const, moves: [{ name: "Old", seconds: 30 }] } });
    expect(foldRoutines([set(ROUTINES_RESET_AT - 1)]).morning).toMatchObject({ custom: false, moves: DEFAULT_ROUTINES.morning });
    expect(foldRoutines([set(ROUTINES_RESET_AT + 1)]).morning.custom).toBe(true);
  });

  it("every weekday has one plan and no hard session sits the day before football", () => {
    for (const days of Object.values(SCHEDULE)) {
      expect(days.map((d) => d.dow)).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(days[6]!.kind).toBe("football");
      const saturday = days[5]!.session ? session(days[5]!.session)! : null;
      expect(saturday === null || ["aerobic", "prevention", "upper"].includes(saturday.focus)).toBe(true);
    }
  });
});

describe("weekPlan", () => {
  // Monday 12, Tuesday 13, Wednesday 14 April 2027.
  it("gives today's session by weekday and when to do it", () => {
    const mon = weekPlan([], "2027-04-12");
    expect(mon.next?.id).toBe("prevention");
    expect(mon.reason).toMatch(/06:05/);
    expect(weekPlan([], "2027-04-15").next?.id).toBe("strength-a");
    expect(weekPlan([], "2027-04-16").next?.id).toBe("strength-b");
    expect(weekPlan([], "2027-04-17").next?.id).toBe("aerobic");
    expect(weekPlan([], "2027-04-12", "exam").next?.id).toBe("prevention");
    expect(weekPlan([], "2027-04-15", "exam").next?.id).toBe("minimum");
  });

  it("marks sessions done when logged any day this week and names missed ones", () => {
    const plan = weekPlan([w("2027-04-12", titled("prevention"))], "2027-04-14");
    expect(plan.days.map((d) => d.state)).toEqual(["done", "missed", "today", "later", "later", "later", "later"]);
    expect(plan.next?.id).toBe("speed");
    expect(plan.reason).toMatch(/Missed Upper body/);
    const swapped = weekPlan([w("2027-04-13", titled("speed"))], "2027-04-14");
    expect(swapped.next).toBeNull();
    expect(swapped.reason).toMatch(/already done/);
  });

  it("lets speed follow upper body, but swaps it for an easy run after a legs-hard session or a match", () => {
    expect(weekPlan([w("2027-04-13", titled("upper"))], "2027-04-14").next?.id).toBe("speed");
    const afterStrength = weekPlan([w("2027-04-13", titled("strength-b"))], "2027-04-14");
    expect(afterStrength.next?.id).toBe("aerobic");
    expect(afterStrength.reason).toMatch(/speed tomorrow/);
    expect(weekPlan([], "2027-04-14", "normal", ["2027-04-13"]).next?.id).toBe("aerobic");
  });

  it("suggests nothing on rest days or after today's session, and recovery on Sunday", () => {
    expect(weekPlan([], "2027-04-13", "exam").next).toBeNull();
    const sunday = weekPlan([], "2027-04-18", "normal", ["2027-04-18"]);
    expect(sunday.next?.id).toBe("recovery");
    expect(weekPlan([w("2027-04-18", titled("recovery"))], "2027-04-18").next).toBeNull();
    expect(weekPlan([w("2027-04-12", titled("strength-a"))], "2027-04-12").next).toBeNull();
  });

  it("keeps one rotation list per mode for older callers", () => {
    expect(ROTATION.normal).toEqual(["prevention", "upper", "speed", "strength-a", "strength-b", "aerobic", "recovery"]);
    expect(ROTATION.exam).toEqual(["prevention", "minimum", "aerobic", "recovery"]);
  });
});

describe("targetFor", () => {
  const pushups = session("upper")!.exercises.find((e) => e.name === "Push-ups")!;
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
