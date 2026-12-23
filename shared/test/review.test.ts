import { describe, expect, it } from "vitest";
import { ACTIVITIES, addDays, londonInstant, type BlockView } from "../src/chronos";
import { weekReview, type ReviewInput } from "../src/review";
import { SESSIONS } from "../src/plans";
import type { Todo } from "../src/todos";

const MON = "2027-01-11";
const at = (offset: number, minutes: number) => londonInstant(addDays(MON, offset), minutes);
const H = 60;
/** Sunday 18:30, when Dan reviews. */
const NOW = at(6, 18 * H + 30);
const [REVISION, , CHESS, , GYM] = ACTIVITIES.map((a) => a.id) as [string, string, string, string, string];

const session = (id: string, from: number, mins: number, activityId: string | null = REVISION) => ({
  id, activityId, confirmed: false, events: [{ type: "start" as const, at: from }, { type: "finish" as const, at: from + mins * 60_000 }],
});
const block = (id: string, start: number, mins: number, more: Partial<BlockView> = {}): BlockView => ({
  id, activityId: REVISION, subject: "AQA Maths", start, end: start + mins * 60_000, deleted: false, plannedAt: at(-1, 0), ...more,
});
const todo = (id: string, list: "day" | "week", on: string, doneAt: number | null = null): Todo => ({ id, title: id, list, on, createdAt: 0, doneAt });
const review = (more: Partial<ReviewInput> = {}) => weekReview({
  day: MON, now: NOW, sessions: [], activities: ACTIVITIES, blocks: [], papers: [], attempts: [], ticks: [],
  workouts: [], athlete: [], planMode: "normal", todos: [], quests: [], ledger: [], ...more,
});
const slips = (r: ReturnType<typeof review>, area: string) => r.slipped.filter((s) => s.area === area).map((s) => `${s.title}: ${s.detail}`);

describe("weekly review", () => {
  it("adds up focus by day, splits practice out and compares with this time last week", () => {
    const r = review({ sessions: [
      session("a", at(0, 18 * H), 60), session("b", at(0, 20 * H), 30, CHESS), session("c", at(2, 18 * H), 45),
      session("last", at(-7, 18 * H), 50), session("gym", at(3, 7 * H), 60, GYM), session("last-gym", at(-6, 7 * H), 60, GYM), // Timed, but not focus.
      session("last-later", at(-1, 20 * H), 90), // Sunday evening last week, after 18:30: not compared yet.
    ] });
    expect(r.focus.studyMs / 60_000).toBe(105);
    expect(r.focus.practiceMs / 60_000).toBe(30);
    expect(r.focus.otherMs / 60_000).toBe(60);
    expect(r.focus.activeDays).toBe(2);
    expect(r.focus.beforeMs / 60_000).toBe(50);
    expect(r.focus.byActivity.map((a) => a.name)).toEqual(["Revision", "Chess"]);
    // Once the week is over, the whole week before counts.
    expect(review({ now: at(8, 0), sessions: [session("x", at(-1, 20 * H), 90)] }).focus.beforeMs / 60_000).toBe(90);
  });

  it("lists planned study and practice the timer did not cover, grouped by title", () => {
    const r = review({
      sessions: [session("a", at(0, 18 * H), 50), session("b", at(1, 18 * H), 20)],
      blocks: [
        block("kept", at(0, 18 * H), 50), block("part", at(1, 18 * H), 50), block("none", at(3, 18 * H), 50),
        block("chess", at(2, 12 * H), 30, { activityId: CHESS, subject: null }),
        block("gym", at(2, 7 * H), 60, { activityId: GYM }), // The timer says nothing about these.
        block("tonight", at(6, 20 * H), 50), block("deleted", at(4, 18 * H), 50, { deleted: true }),
        block("afterwards", at(4, 18 * H), 50, { plannedAt: at(5, 0) }),
      ],
    });
    expect(r.plan).toEqual({ due: 4, done: 1 });
    expect(slips(r, "study")).toEqual(["Revision · AQA Maths: Tue 18:00 (20 of 50 min), Thu 18:00"]);
    expect(slips(r, "practice")).toEqual(["Chess: Wed 12:00"]);
  });

  it("marks training days, and never calls days before the plan began missed", () => {
    const workout = { id: "w", at: at(1, 6 * H), title: SESSIONS.find((s) => s.id === "upper")!.title, exercises: [{ name: "Press-up", sets: [{ reps: 10 }] }] };
    const r = review({ workouts: [workout], athlete: [{ id: "w", kind: "workout", at: workout.at }, { id: "m", kind: "match", at: at(6, 11 * H) }] });
    const marks = r.training.days.map((d) => d.mark);
    expect(marks[0]).toBe("missed");
    expect(marks[1]).toBe("done");
    expect(r.training.due).toBe(r.training.done + marks.filter((m) => m === "missed").length);
    expect(slips(r, "training")[0]).toMatch(/^Workouts not logged: Mon Football armour, Wed Speed and power/);
    expect(r.workoutStreak.current).toBe(1);

    const old = review({ day: "2026-12-14", now: londonInstant("2026-12-30", 0) });
    expect(old.training.days.every((d) => d.mark === "none")).toBe(true);
    expect(old.slipped).toEqual([]);
  });

  it("counts missed stretches only after the first one ever logged, and leaves today open", () => {
    const night = (n: number) => ({ id: `n${n}`, kind: "night" as const, at: at(n, 22 * H) });
    const r = review({ athlete: [night(1), night(2), night(4), night(5)] });
    const s = r.stretches.find((x) => x.kind === "night")!;
    expect(s.days).toEqual(["none", "done", "done", "missed", "done", "done", "open"]);
    expect(s.streak).toMatchObject({ current: 2, best: 2 });
    expect(r.slipped.filter((x) => x.title === "Night stretch")).toEqual([{ area: "training", title: "Night stretch", detail: "Not logged Thu" }]);
    expect(r.slipped.some((x) => x.title === "Morning stretch")).toBe(false);
  });

  it("shows unfinished to-dos and quests, and what was earned", () => {
    const quest = (state: "active" | "complete" | "dropped", name: string) => ({ week: MON, state, name, have: 2, need: 3, unit: "papers" }) as unknown as ReviewInput["quests"][number];
    const r = review({
      todos: [todo("essay", "week", MON), todo("done", "week", MON, at(2, 0)), todo("email", "day", addDays(MON, 3)), todo("today", "day", addDays(MON, 6)), todo("old", "day", addDays(MON, -3))],
      quests: [quest("active", "Paper trail"), quest("complete", "Matchday"), quest("dropped", "Gone")],
      ledger: [{ at: at(-1, 0), source: "focus", ref: "x", xp: 100 }, { at: at(1, 0), source: "focus", ref: "y", xp: 40 }],
    });
    expect(slips(r, "todo")).toEqual(["essay: Still on this week's list", "email: From Thu, still to do"]);
    expect(slips(r, "quest")).toEqual(["Paper trail: 2 of 3 papers so far"]);
    expect(r.quests).toEqual({ done: 1, total: 2 });
    expect(r.todos.done).toBe(1);
    expect(r.xp).toEqual({ gained: 40, levelBefore: 1, levelAfter: 2 });
  });
});
