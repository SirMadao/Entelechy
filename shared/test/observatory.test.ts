import { describe, expect, it } from "vitest";
import type { AttemptView, PaperView } from "../src/academy/papers";
import { EXAM_DEFAULTS } from "../src/academy/revision";
import { ACTIVITIES, addDays, londonInstant, type BlockView } from "../src/chronos";
import { chronosLink, readChronosLink } from "../src/ideas";
import { bestRise, compareHeadline, hours, hoursInWords, ideaInWindow, nextWeek, observe, planHeadline, RUN_TESTS, studySubjects, topicHeadline, windowName, type ObservatoryInput } from "../src/observatory";
import { SESSIONS } from "../src/plans";
import { BUILT_IN_TESTS } from "../src/sport";

const MON = "2027-01-11";
const H = 60;
const at = (offset: number, minutes: number) => londonInstant(addDays(MON, offset), minutes);
/** The Monday after, so the whole week has passed. */
const NOW = at(7, 0);
const [REVISION, PAPER, CHESS, , GYM] = ACTIVITIES.map((a) => a.id) as [string, string, string, string, string];

const session = (id: string, from: number, mins: number, activityId: string | null = REVISION) => ({
  id, activityId, confirmed: false, events: [{ type: "start" as const, at: from }, { type: "finish" as const, at: from + mins * 60_000 }],
});
const block = (id: string, start: number, mins: number, more: Partial<BlockView> = {}): BlockView => ({
  id, activityId: REVISION, subject: "AQA Maths", start, end: start + mins * 60_000, deleted: false, plannedAt: at(-1, 0), ...more,
});
/** A 100-mark P1: 40 on integration, 20 shared by integration and algebra, 40 on algebra. */
const paper = (id: string, more: Partial<PaperView> = {}): PaperView => ({
  id, createdAt: 0, deleted: false, subject: "aqa-7357", component: "P1", series: id,
  parts: [{ label: "1", marks: 40, topics: ["H1"] }, { label: "2", marks: 20, topics: ["H2", "B1"] }, { label: "3", marks: 40, topics: ["B2"] }], ...more,
});
const sat = (paperId: string, satOn: string | null, marks: AttemptView["marks"], more: Partial<AttemptView> = {}): AttemptView => ({
  id: `${paperId}-${satOn}`, paperId, condition: "timed", satOn, createdAt: 0, marksAt: 0, marks, mistakes: {}, deleted: false, ...more,
});
const input = (more: Partial<ObservatoryInput> = {}): ObservatoryInput => ({
  day: MON, now: NOW, sessions: [], activities: ACTIVITIES, blocks: [], papers: [], attempts: [], exams: EXAM_DEFAULTS,
  workouts: [], athlete: [], results: [], template: [[], [], [], [], [], [], []], ...more,
});
const three = {
  papers: [paper("a"), paper("b"), paper("c")],
  attempts: [sat("a", "2026-12-20", { "1": 20, "2": 10, "3": 38 }), sat("b", "2027-01-03", { "1": 30, "2": 20, "3": 30 }), sat("c", "2027-01-16", { "1": 30, "2": 18, "3": 40 })],
};

describe("words", () => {
  it("names two-hour windows", () => {
    expect([480, 600, 720, 1320, 0].map(windowName)).toEqual(["8 to 10 am", "10 am to 12 pm", "12 to 2 pm", "10 pm to midnight", "midnight to 2 am"]);
  });
  it("writes hours", () => {
    expect([0, 30, 60, 65, 105].map((m) => hours(m * 60_000))).toEqual(["0m", "30m", "1h", "1h 05m", "1h 45m"]);
    expect(hoursInWords(90 * 60_000)).toBe("1 hour 30 minutes");
  });
});

describe("study", () => {
  it("ranks marks lost over three papers and splits a shared part", () => {
    const p = observe(input(three)).study.paper;
    expect(p.key).toBe("aqa-7357/P1");
    expect(p.scores.map((s) => s.pct)).toEqual([68, 80, 88]);
    // Integration: 20 + 10 + 10 whole, plus half of 10 + 2. Algebra: 2 + 10, plus the other half.
    expect(p.topics!.rows).toEqual([{ id: "H", name: "Integration", lost: 46 }, { id: "B", name: "Algebra and functions", lost: 18 }]);
    expect(p.topics).toMatchObject({ lost: 64, available: 300 });
    expect(p.topics!.missed[0]).toEqual({ paperId: "a", series: "a", label: "1", lost: 20 });
    expect(topicHeadline(p)).toBe("You lost the most marks on integration.");
  });

  it("uses only dated, timed, finished sittings, the latest of each paper, up to the end of the week", () => {
    const whole = { "1": 40, "2": 20, "3": 40 };
    const p = observe(input({
      papers: [paper("a"), paper("b"), paper("c"), paper("d"), paper("gone", { deleted: true })],
      attempts: [
        sat("a", "2027-01-02", { "1": 0, "2": 0, "3": 0 }), sat("a", "2027-01-12", whole),
        sat("b", "2027-01-12", whole, { condition: "untimed" }), sat("b", null, whole), sat("b", "2027-01-12", { "1": 5 }),
        sat("c", "2027-01-20", whole), sat("gone", "2027-01-12", whole),
        sat("d", "2027-01-13", { "1": "skip", "2": "skip", "3": 40 }), // Only 40 of 100 marks tried.
      ],
    })).study.paper;
    expect(p.scores.map((s) => [s.paperId, s.on, s.pct])).toEqual([["a", "2027-01-12", 100]]);
    expect(p.topics).toBeNull();
  });

  it("leaves skipped parts out of the score", () => {
    const s = observe(input({ papers: [paper("a")], attempts: [sat("a", "2027-01-12", { "1": 20, "2": "skip", "3": 40 })] })).study.paper.scores[0]!;
    expect(s).toMatchObject({ scored: 60, available: 80, skipped: 1, pct: 75 });
  });

  it("opens on the paper with enough evidence and the nearest exam, unless one is chosen", () => {
    const fm = (id: string) => paper(id, { subject: "edexcel-9fm0", component: "CP1", parts: [{ label: "1", marks: 75, topics: ["CP1.1"] }] });
    const all = { papers: [...three.papers, fm("x"), fm("y"), fm("z")], attempts: [...three.attempts, ...["x", "y", "z"].map((id) => sat(id, "2027-01-12", { "1": 50 }))] };
    expect(observe(input(all)).study.paper.key).toBe("edexcel-9fm0/CP1");
    expect(observe(input({ ...all, paper: "aqa-7357/P1" })).study.paper.key).toBe("aqa-7357/P1");
  });

  it("finds the subject from the block at that time, and never guesses", () => {
    const m = 60_000;
    const b = [block("m", 0, 60), block("f", 60 * m, 60, { subject: "Edexcel Further Maths" }), block("c", 90 * m, 60, { subject: "OCR Computer Science" })];
    const of = (from: number, to: number, blocks = b) => Object.fromEntries([...studySubjects({ from: from * m, to: to * m }, blocks)].map(([k, v]) => [String(k), v / m]));
    expect(of(0, 60)).toEqual({ "AQA Maths": 60 });
    expect(of(30, 120)).toEqual({ "AQA Maths": 30, "Edexcel Further Maths": 30, null: 30 }); // The last half hour has two.
    expect(of(200, 230)).toEqual({ null: 30 });
    expect(of(0, 80, [b[0]!])).toEqual({ "AQA Maths": 80 }); // Ran 20 minutes over.
    expect(of(50, 200, [b[0]!])).toEqual({ "AQA Maths": 10, null: 140 });
  });

  it("counts down to exams from the last day of the week shown", () => {
    expect(observe(input()).study.exams[0]).toMatchObject({ subject: "Edexcel Further Maths", name: "Core Pure 1", days: 115 });
  });
});

describe("focus", () => {
  it("adds up days and plans, counting overlapping blocks once", () => {
    const o = observe(input({
      sessions: [session("a", at(0, 18 * H), 60), session("b", at(1, 18 * H), 30, CHESS), session("gym", at(1, 7 * H), 60, GYM)],
      blocks: [
        block("a", at(0, 18 * H), 60), block("over", at(0, 18 * H + 30), 60), block("c", at(1, 18 * H), 30, { activityId: CHESS, subject: null }),
        block("gym", at(1, 7 * H), 60, { activityId: GYM }), block("late", at(2, 18 * H), 60, { plannedAt: at(3, 0) }), block("gone", at(2, 18 * H), 60, { deleted: true }),
      ],
    }));
    expect(o.focus.days.map((d) => d.plannedMs / 60_000)).toEqual([90, 30, 0, 0, 0, 0, 0]);
    expect(o.focus.ms / 60_000).toBe(90);
    expect(o.focus.sessions).toBe(2);
    expect(o.focus.shortest?.name).toBe("Mon");
    expect(o.focus.reached.map((d) => d.name)).toEqual(["Tue"]);
    expect(planHeadline(o.focus, false)).toBe("You logged 30 minutes less focus than planned.");
    expect(o.study.revision.rows).toEqual([{ subject: "AQA Maths", ms: 3_600_000 }]);
  });

  it("counts only the plan that has passed in the current week", () => {
    const o = observe(input({ now: at(0, 18 * H + 20), blocks: [block("now", at(0, 18 * H), 60), block("later", at(3, 18 * H), 60)] }));
    expect(o.current).toBe(true);
    expect(o.focus.plannedMs / 60_000).toBe(20);
  });

  it("splits the heatmap at two-hour lines and midnight, but keeps a late session on the day it began", () => {
    const o = observe(input({ sessions: [session("a", at(0, 9 * H + 30), 60), session("b", at(2, 23 * H + 30), 60)] }));
    const cell = (start: number, day: number) => (o.focus.heat.find((h) => h.start === start)?.days[day] ?? 0) / 60_000;
    expect([cell(480, 0), cell(600, 0), cell(1320, 2), cell(0, 3)]).toEqual([30, 30, 30, 30]);
    expect(o.focus.days.map((d) => d.ms / 60_000)).toEqual([60, 0, 60, 0, 0, 0, 0]);
    expect(o.focus.heat).toHaveLength(12);
    expect(o.focus.busiest).toBeNull(); // Two days are not a pattern.
  });

  it("names the busiest window after five logged days", () => {
    const o = observe(input({ sessions: [0, 1, 2, 3, 4].map((d) => session(`m${d}`, at(d, 8 * H), 60)).concat(session("e", at(4, 18 * H), 90)) }));
    expect(o.focus.busiest).toEqual({ start: 480, ms: 5 * 3_600_000, days: 5 });
    expect(o.focus.heat).toHaveLength(8);
  });
});

describe("body", () => {
  const w = (id: string, day: number, session: string) => ({ id, at: at(day, 7 * H), title: SESSIONS.find((s) => s.id === session)!.title, exercises: [{ name: "x", sets: [{ reps: 1 }] }] });

  it("sorts logs into workouts, stretches, runs and football", () => {
    const workouts = [w("push", 1, "upper"), w("run", 5, "aerobic"), w("roll", 6, "recovery")];
    const o = observe(input({
      workouts,
      athlete: [...workouts.map((x) => ({ id: x.id, kind: "workout" as const, at: x.at })), { id: "s", kind: "morning", at: at(5, 6 * H) }, { id: "s2", kind: "night", at: at(5, 21 * H) }, { id: "m", kind: "match", at: at(3, 15 * H) }],
      results: [{ id: "r", testId: [...RUN_TESTS][3]!, at: at(3, 17 * H), value: 8 }, { id: "j", testId: BUILT_IN_TESTS.find((t) => t.name === "Long jump")!.id, at: at(4, 17 * H), value: 5 }],
    }));
    expect(Object.fromEntries(o.body.rows.map((r) => [r.kind, r.days.map(Number).join("")]))).toEqual({ workout: "0100000", stretch: "0000011", run: "0001010", football: "0001000" });
    expect(o.body.trainingDays).toBe(3);
    expect(o.body.stretchStreak).toBe(2);
    expect(o.body.trainingWeeks).toBe(1);
  });

  it("points at real run tests", () => {
    const names = BUILT_IN_TESTS.filter((t) => RUN_TESTS.has(t.id)).map((t) => t.name);
    expect(names).toHaveLength(RUN_TESTS.size);
    expect(names).toContain("5 km");
  });

  it("compares study on days with and without training, from the first Athlete log", () => {
    const athlete = [0, 1, 2, 3].map((d) => ({ id: `t${d}`, kind: "match" as const, at: at(d, 7 * H) }));
    const sessions = [...[0, 1, 2, 3].map((d) => session(`a${d}`, at(d, 18 * H), 60)), ...[4, 5, 6].map((d) => session(`b${d}`, at(d, 18 * H), 90)), session("before", at(-3, 18 * H), 300)];
    const thin = observe(input({ athlete, sessions })).body.compare;
    expect(thin).toMatchObject({ from: MON, ready: false, trained: { days: 4 }, rest: { days: 3 } });
    expect(compareHeadline(thin)).toBeNull();
    const full = observe(input({ day: addDays(MON, 7), now: at(8, 12 * H), athlete, sessions: [...sessions, session("b7", at(7, 18 * H), 90), session("today", at(8, 9 * H), 5)] })).body.compare;
    expect(full).toMatchObject({ ready: true, trained: { days: 4, meanMs: 3_600_000 }, rest: { days: 4, meanMs: 5_400_000 } });
    expect(compareHeadline(full)).toBe("You averaged 30 minutes less study on training days.");
  });
});

describe("weekly review", () => {
  it("finds the biggest score rise of the week", () => {
    expect(bestRise(input(three))).toMatchObject({ before: { pct: 80 }, after: { pct: 88 } });
    expect(bestRise(input({ ...three, day: addDays(MON, 7), now: at(9, 0) }))).toBeNull();
  });

  const suggest = (more: Partial<ObservatoryInput> = {}) => { const i = input({ ...three, now: at(6, 18 * H), ...more }); return nextWeek(i, observe(i)); };

  it("suggests blocks in free time, on different days", () => {
    const s = suggest({ sessions: [session("a", at(0, 18 * H), 60)], blocks: [block("a", at(0, 18 * H), 60)] });
    expect(s.map((x) => [x.day, x.start, x.min, x.subject, x.planned])).toEqual([
      ["2027-01-18", 1020, 30, "AQA Maths", false],
      ["2027-01-19", 1020, 90, "Edexcel Further Maths", false],
      ["2027-01-20", 1020, 50, "Edexcel Further Maths", false],
    ]);
    expect(s[0]!.text).toBe("Retry the integration questions you lost marks on.");
    expect(s[1]!.activityId).toBe(PAPER);
  });

  it("prefers a block already planned, then a routine slot, and avoids clashes", () => {
    const template: ObservatoryInput["template"] = [[], [{ start: 1110, end: 1160, title: "Maths", activityId: REVISION, subject: "AQA Maths" }], [], [], [], [], []];
    expect(suggest({ template })[1]).toMatchObject({ day: "2027-01-19", start: 1110, min: 30, planned: false });
    expect(suggest({ template, blocks: [block("p", at(10, 18 * H), 50)] }).find((s) => s.planned)).toMatchObject({ day: "2027-01-21", start: 1080, min: 50 });
    const busy = suggest({ blocks: [block("chess", at(7, 17 * H), 60, { activityId: CHESS, subject: null })] });
    expect(busy[0]).toMatchObject({ day: "2027-01-18", start: 1080 });
  });

  it("never suggests a day that has gone", () => {
    expect(suggest({ now: at(9, 12 * H) }).every((s) => s.day > "2027-01-20")).toBe(true);
    expect(suggest({ now: at(20, 0) })).toEqual([]);
  });

  it("finds a free day in the busiest window, using study slots but not others", () => {
    const slot = (activityId: string | null, subject: string | null = null) => [{ start: 480, end: 600, title: "x", activityId, subject }];
    const i = input({ now: at(6, 18 * H), template: [slot(null), slot(REVISION, "OCR Computer Science"), [], [], [], [], []] });
    expect(ideaInWindow(i, observe(i), 480)).toMatchObject({ day: "2027-01-19", start: 480, min: 50, subject: "OCR Computer Science" });
  });
});

describe("links to Chronos", () => {
  it("carries ideas there and drops anything malformed", () => {
    const idea = { day: "2027-01-18", start: 540, min: 30, activityId: REVISION, subject: "AQA Maths", text: "Retry & check: 50%?" };
    expect(readChronosLink(chronosLink([idea])).ideas).toEqual([idea]);
    expect(chronosLink([])).toBe("#/chronos");
    const bad = [{ ...idea, min: 0 }, { ...idea, start: 1439, min: 30 }, { ...idea, subject: "Art" }, { ...idea, day: "2027-99-99" }, { ...idea, activityId: "x" }, null, 3];
    expect(readChronosLink(`#/chronos?ideas=${encodeURIComponent(JSON.stringify([...bad, idea]))}`).ideas).toEqual([idea]);
    expect(readChronosLink("#/chronos?ideas=%7Bnope&day=2027-01-15")).toEqual({ day: "2027-01-15", ideas: [] });
    expect(readChronosLink("#/chronos")).toEqual({ day: null, ideas: [] });
  });
});
