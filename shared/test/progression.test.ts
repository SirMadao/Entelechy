import { describe, expect, it } from "vitest";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import type { AttemptView, PaperView } from "../src/academy/papers";
import { EXAM_DEFAULTS } from "../src/academy/revision";
import { londonInstant } from "../src/chronos";
import { PRACTICE_ACTIVITY } from "../src/practice";
import {
  foldQuests, foldWorn, freshUnlocks, progression, xpForLevel, type AthleteEvent, type ProgressionInput, type ProgSession, type QuestView,
} from "../src/progression";

/* Monday 4 January 2027 is the quest week; London is on GMT then. */
const WEEK = "2027-01-04";
const at = (day: string, hh: number, mm = 0) => londonInstant(day, hh * 60 + mm);
const MON = (hh: number, mm = 0) => at(WEEK, hh, mm);
const MIN = 60_000;

let n = 0;
const id = () => newId(1_800_000_000_000 + ++n);

const session = (from: number, mins: number, extra: Partial<ProgSession> = {}): ProgSession => ({
  id: id(), confirmed: false, activityId: null,
  events: [{ type: "start", at: from }, { type: "finish", at: from + mins * MIN }], ...extra,
});

const paper = (subject: string, component: string, parts: { label: string; marks: number; topics: string[] }[], createdAt = MON(0, 1)): PaperView =>
  ({ id: id(), subject, component, series: "June 2023", parts, createdAt, deleted: false });
const aqa = (topics: [string, string] = ["B1", "B2"]) => paper("aqa-7357", "P1", [{ label: "1", marks: 10, topics: [topics[0]] }, { label: "2", marks: 10, topics: [topics[1]] }]);

const attempt = (p: PaperView, marks: Record<string, number | "skip">, when: number, extra: Partial<AttemptView> = {}): AttemptView => ({
  id: id(), paperId: p.id, condition: "timed", satOn: null, createdAt: when, marksAt: when, marks, mistakes: {},
  marksLog: [{ at: when, marks, mistakes: extra.mistakes ?? {} }], deleted: false, ...extra,
});

const quest = (kind: QuestView["kind"], target: number, acceptedAt = MON(9), extra: Partial<QuestView> = {}): QuestView =>
  ({ id: id(), week: WEEK, kind, target, acceptedAt, droppedAt: null, ...extra });

const run = (over: Partial<ProgressionInput>) =>
  progression({ sessions: [], papers: [], attempts: [], blocks: [], quests: [], exams: [], worn: null, now: at("2027-01-12", 20), ...over });

describe("quest records", () => {
  const DEVICE = id();
  const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], createdAt = MON(9)): EntRecord<K> => ({ id: id(), kind, ref, deviceId: DEVICE, createdAt, body });

  it("accepts a quest on a Monday week and refuses bad ones", () => {
    expect(validateRecord(rec("quest.accept", id(), { week: WEEK, kind: "focus", target: 10 })).ok).toBe(true);
    expect(validateRecord(rec("quest.accept", id(), { week: WEEK, kind: "weakspot", target: 1, topic: { subject: "aqa-7357", code: "B1" } })).ok).toBe(true);
    expect(validateRecord(rec("quest.accept", id(), { week: "2027-01-05", kind: "focus", target: 10 }))).toEqual({ ok: false, problem: "bad week" });
    expect(validateRecord(rec("quest.accept", id(), { week: WEEK, kind: "loot" as "focus", target: 1 }))).toEqual({ ok: false, problem: "unknown quest" });
    expect(validateRecord(rec("quest.accept", id(), { week: WEEK, kind: "focus", target: 0 }))).toEqual({ ok: false, problem: "bad target" });
    expect(validateRecord(rec("quest.accept", id(), { week: WEEK, kind: "weakspot", target: 1, topic: { subject: "aqa-7357", code: "ZZ" } }))).toEqual({ ok: false, problem: "unknown topic" });
    expect(validateRecord(rec("quest.accept", id(), { week: WEEK, kind: "focus", target: 1, topic: { subject: "aqa-7357", code: "B1" } }))).toEqual({ ok: false, problem: "unexpected field" });
    expect(validateRecord(rec("quest.drop", id(), {})).ok).toBe(true);
    expect(validateRecord(rec("title.wear", id(), { titleId: "topic:aqa-7357:B1" })).ok).toBe(true);
    expect(validateRecord(rec("title.wear", id(), { titleId: null })).ok).toBe(true);
    expect(validateRecord(rec("title.wear", id(), { titleId: "<script>" })).ok).toBe(false);
  });

  it("folds accepts and drops: the first accept wins, a drop never precedes its accept", () => {
    const q = id();
    const views = foldQuests([
      rec("quest.accept", q, { week: WEEK, kind: "focus", target: 10 }, MON(9)),
      rec("quest.accept", q, { week: WEEK, kind: "focus", target: 2 }, MON(10)),
      rec("quest.drop", q, {}, MON(11)),
    ]);
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ target: 10, acceptedAt: MON(9), droppedAt: MON(11) });
  });

  it("wears the latest chosen title", () => {
    const a = rec("title.wear", id(), { titleId: "level:3" }, MON(9));
    const b = rec("title.wear", id(), { titleId: null }, MON(10));
    expect(foldWorn([b, a])).toBeNull();
    expect(foldWorn([a])).toBe("level:3");
  });
});

describe("quests", () => {
  it("counts focus only from acceptance, finishes once, and pays its reward into XP", () => {
    const before = session(MON(7), 60); // before accepting: does not count
    const after = [session(MON(10), 60), session(at("2027-01-05", 10), 60)];
    const q = quest("focus", 2);
    const p = run({ sessions: [before, ...after], quests: [q] });
    const s = p.quests[0]!;
    expect(s).toMatchObject({ state: "complete", have: 2, need: 2, reward: 10 });
    expect(s.completedAt).toBe(at("2027-01-05", 11));
    expect(p.total).toBe(180 + 10);
    expect(p.ledger.filter((g) => g.source === "quest")).toEqual([{ at: s.completedAt, source: "quest", ref: q.id, xp: 10 }]);
  });

  it("is missed without penalty when the week ends, and dropping stops it", () => {
    const missed = run({ sessions: [session(MON(10), 30)], quests: [quest("focus", 5)] });
    expect(missed.quests[0]).toMatchObject({ state: "missed", have: 0.5 });
    expect(missed.total).toBe(30);
    const dropped = run({ sessions: [session(MON(10), 30)], quests: [quest("focus", 5, MON(9), { droppedAt: MON(9, 30) })], now: MON(12) });
    expect(dropped.quests[0]!.state).toBe("dropped");
  });

  it("allows three quests at a time, no duplicates, and only inside their week", () => {
    const qs = [quest("focus", 1, MON(9)), quest("papers", 1, MON(9, 1)), quest("deep", 1, MON(9, 2)), quest("days", 2, MON(9, 3)), quest("focus", 3, MON(9, 4))];
    expect(run({ quests: qs }).quests.map((q) => q.state)).toEqual(["missed", "missed", "missed", "void", "void"]);
    // Dropping one frees its slot for a quest accepted after the drop.
    const freed = [quest("focus", 1, MON(9), { droppedAt: MON(9, 5) }), quest("papers", 1, MON(9, 1)), quest("deep", 1, MON(9, 2)), quest("days", 2, MON(9, 10))];
    expect(run({ quests: freed }).quests.map((q) => q.state)).toEqual(["dropped", "missed", "missed", "missed"]);
    expect(run({ quests: [quest("focus", 1, at("2027-01-11", 9))] }).quests[0]!.state).toBe("void");
  });

  it("takes the reward back when the paper that finished it is deleted", () => {
    const p = aqa();
    const a = attempt(p, { "1": 5, "2": 7 }, MON(12));
    const q = quest("papers", 1);
    expect(run({ papers: [p], attempts: [a], quests: [q] }).quests[0]!.state).toBe("complete");
    const gone = run({ papers: [p], attempts: [{ ...a, deleted: true }], quests: [q] });
    expect(gone.quests[0]!.state).toBe("missed");
    expect(gone.ledger.some((g) => g.source === "quest")).toBe(false);
  });

  it("dates a paper by when its last mark went in, so editing mistakes later does not move it", () => {
    const p = aqa();
    const a = attempt(p, { "1": 5, "2": 7 }, MON(12), {
      marksLog: [{ at: MON(12), marks: { "1": 5 }, mistakes: {} }, { at: MON(13), marks: { "2": 7 }, mistakes: {} }, { at: at("2027-01-20", 9), marks: {}, mistakes: { "1": "slip" } }],
      marksAt: at("2027-01-20", 9),
    });
    expect(run({ papers: [p], attempts: [a], quests: [quest("papers", 1)] }).quests[0]!.completedAt).toBe(MON(13));
  });

  it("counts the weak spot, two subjects, kept plans, an unbroken session and mistake types", () => {
    const p1 = aqa(["B1", "B2"]);
    const p2 = paper("ocr-h446", "P1", [{ label: "1", marks: 10, topics: ["1.1.1"] }]);
    const a1 = attempt(p1, { "1": 3, "2": 10 }, MON(12), { mistakes: { "1": "method" } });
    const a2 = attempt(p2, { "1": 6 }, MON(14));
    const deep = session(at("2027-01-06", 9), 95);
    const paused = { ...session(at("2027-01-07", 9), 120), events: [
      { type: "start" as const, at: at("2027-01-07", 9) }, { type: "pause" as const, at: at("2027-01-07", 10) },
      { type: "resume" as const, at: at("2027-01-07", 10, 5) }, { type: "finish" as const, at: at("2027-01-07", 11) },
    ] };
    const block = { id: id(), start: at("2027-01-06", 9), end: at("2027-01-06", 10) };
    const qs = [
      quest("weakspot", 1, MON(9), { topic: { subject: "aqa-7357", code: "B1" } }),
      quest("subjects", 2, MON(9, 1)),
      quest("mistakes", 1, MON(9, 2)),
    ];
    const p = run({ papers: [p1, p2], attempts: [a1, a2], sessions: [deep, paused], blocks: [block], quests: qs });
    expect(p.quests.map((q) => [q.kind, q.state, q.completedAt])).toEqual([
      ["weakspot", "complete", MON(12)], ["subjects", "complete", MON(14)], ["mistakes", "complete", MON(12)],
    ]);
    // All three done: the Full sweep bonus.
    expect(p.ledger.filter((g) => g.source === "quest").map((g) => g.xp)).toEqual([30, 20, 40, 25]);

    const next = run({ sessions: [deep, paused], blocks: [block], quests: [quest("deep", 1), quest("plans", 1, MON(9, 1))] });
    expect(next.quests.map((q) => q.completedAt)).toEqual([at("2027-01-06", 10, 35), at("2027-01-06", 10)]);
  });

  it("counts days with 30 focused minutes, chess minutes and Athlete stretches", () => {
    const sessions = [session(at("2027-01-05", 9), 30), session(at("2027-01-06", 9), 29), session(at("2027-01-07", 9), 40, { activityId: PRACTICE_ACTIVITY.chess })];
    const athlete: AthleteEvent[] = [
      { id: id(), kind: "morning", at: at("2027-01-05", 7) }, { id: id(), kind: "morning", at: at("2027-01-05", 8) },
      { id: id(), kind: "morning", at: at("2027-01-06", 7) }, { id: id(), kind: "workout", at: at("2027-01-06", 17) },
    ];
    const p = run({ sessions, athlete, quests: [quest("days", 2), quest("chess", 30, MON(9, 1)), quest("morning", 2, MON(9, 2))] });
    expect(p.quests.map((q) => [q.state, q.have])).toEqual([["complete", 2], ["complete", 30], ["complete", 2]]);
  });

  it("suggests quests sized from recent weeks, leaving out ones already taken", () => {
    // Four weeks of 10 hours a week before the quest week.
    const history = [-28, -21, -14, -7].flatMap((d) => [0, 1, 2, 3, 4].map((i) => session(at("2027-01-04", 9) + (d + i) * 86_400_000, 120)));
    const p = run({ sessions: history, quests: [quest("papers", 1)], now: MON(12) });
    const focus = p.offers.find((o) => o.kind === "focus")!;
    expect(focus).toMatchObject({ target: 11, reward: 55, week: WEEK });
    expect(p.offers.find((o) => o.kind === "days")!.target).toBe(6);
    expect(p.offers.some((o) => o.kind === "papers")).toBe(false);
    expect(p.offers.some((o) => o.kind === "workout")).toBe(false); // Athlete not built yet
    expect(run({ athlete: [], now: MON(12) }).offers.map((o) => o.kind)).toEqual(expect.arrayContaining(["workout", "morning", "night"]));
    // A fresh start gets gentle defaults.
    expect(run({ now: MON(12) }).offers.find((o) => o.kind === "focus")!.target).toBe(5);
  });

  it("offers the topic with the most marks at stake as the weak spot", () => {
    const papers = [aqa(["B1", "B2"]), aqa(["B1", "B2"])];
    const attempts = papers.map((p) => attempt(p, { "1": 1, "2": 9 }, MON(8)));
    expect(run({ papers, attempts, now: MON(12) }).offers.find((o) => o.kind === "weakspot")).toMatchObject({ topic: { subject: "aqa-7357", code: "B1" } });
  });
});

describe("titles", () => {
  it("climbs the level path and wears the highest level title by default", () => {
    const p = run({ sessions: [session(MON(9), 120 + 306), { ...session(MON(20), 1), confirmed: true }] });
    // 427 minutes, confirmed? The first is over 3 hours, so it waits on the check.
    expect(p.titles.find((t) => t.id === "level:3")!.earnedAt).toBeNull();
    const ok = run({ sessions: [session(MON(9), 120 + 306, { confirmed: true })] });
    expect(ok.level.level).toBe(3);
    expect(xpForLevel(3)).toBe(426);
    expect(ok.titles.find((t) => t.id === "level:3")!.earnedAt).toBe(MON(9) + 426 * MIN);
    expect(ok.worn.name).toBe("Seeker");
  });

  it("gives result titles for the best whole paper, never with help, never taken by a worse one", () => {
    const p = aqa();
    const good = attempt(p, { "1": 9, "2": 8 }, MON(12)); // 85%
    const worse = attempt(p, { "1": 2, "2": 2 }, MON(14));
    const helped = attempt(p, { "1": 10, "2": 10 }, MON(15), { condition: "help" });
    const r = run({ papers: [p], attempts: [good, worse, helped] });
    const earned = r.titles.filter((t) => t.group === "result" && t.earnedAt !== null).map((t) => t.name);
    expect(earned).toEqual(["Iron Mathematician", "Silver Mathematician", "Gold Mathematician"]);
    expect(r.titles.find((t) => t.id === "result:aqa-7357:gold")).toMatchObject({ earnedAt: MON(12), ref: good.id });
    // Deleting the paper that earned it is a correction, so the title goes (D-029).
    const fixed = run({ papers: [p], attempts: [{ ...good, deleted: true }, worse] });
    expect(fixed.titles.filter((t) => t.group === "result" && t.earnedAt !== null)).toEqual([]);
    expect(run({ papers: [p], attempts: [attempt(p, { "1": 10, "2": 10 }, MON(12))] }).titles.find((t) => t.id === "result:flawless")!.earnedAt).toBe(MON(12));
  });

  it("names a Conqueror when a weak topic turns strong", () => {
    // Two bad papers in January make B1 weak; six good ones in April, with January fading, make it strong.
    const days = ["2027-01-05", "2027-01-06", "2027-04-01", "2027-04-02", "2027-04-03", "2027-04-04", "2027-04-05", "2027-04-06"];
    const papers = days.map(() => aqa(["B1", "B2"]));
    const attempts = papers.map((p, i) => attempt(p, i < 2 ? { "1": 0, "2": 9 } : { "1": 10, "2": 9 }, at(days[i]!, 9), { satOn: days[i]! }));
    const r = run({ papers, attempts, now: at("2027-04-07", 9) });
    const won = r.titles.find((t) => t.id === "topic:aqa-7357:B1");
    expect(won?.name).toBe("Conqueror of Laws of indices, rational exponents");
    expect(won!.earnedAt).toBe(at("2027-04-05", 9));
    // Only ever strong: no conquest.
    const easy = papers.map((p, i) => attempt(p, { "1": 10, "2": 9 }, at(days[i]!, 9), { satOn: days[i]! }));
    expect(run({ papers, attempts: easy }).titles.some((t) => t.id === "topic:aqa-7357:B1")).toBe(false);
  });

  it("falls back to the level title when the chosen one is not held", () => {
    const r = run({ worn: "result:flawless" });
    expect(r.worn.id).toBe("level:1");
  });
});

describe("achievements", () => {
  const got = (r: ReturnType<typeof run>, achievementId: string) => r.achievements.find((a) => a.id === achievementId)!;

  it("marks focus milestones", () => {
    const s = [session(MON(6), 61), session(at("2027-01-05", 22, 30), 20)];
    const r = run({ sessions: s });
    expect(got(r, "first-light").earnedAt).toBe(MON(7, 1));
    expect(got(r, "hour-of-power")).toMatchObject({ earnedAt: MON(7, 1), ref: s[0]!.id });
    expect(got(r, "early-bird").earnedAt).toBe(MON(7, 1));
    expect(got(r, "night-owl").earnedAt).toBe(at("2027-01-05", 22, 50));
    expect(got(r, "century")).toMatchObject({ earnedAt: null, progress: { have: 1, need: 100 } });
  });

  it("marks Academy milestones: All Three, Comeback, Clean Part and Prepared", () => {
    const m = aqa();
    const f = paper("edexcel-9fm0", "CP1", [{ label: "1", marks: 8, topics: ["CP1.1"] }]);
    const c = paper("ocr-h446", "P1", [{ label: "1", marks: 10, topics: ["1.1.1"] }]);
    const attempts = [
      attempt(m, { "1": 2, "2": 5 }, MON(10)),
      attempt(f, { "1": 8 }, MON(11)),
      attempt(c, { "1": 5 }, at("2027-01-06", 10)),
      attempt(m, { "1": 6, "2": 5 }, at("2027-01-07", 10)),
    ];
    const r = run({ papers: [m, f, c], attempts, exams: EXAM_DEFAULTS });
    expect(got(r, "all-three").earnedAt).toBe(at("2027-01-06", 10));
    expect(got(r, "comeback")).toMatchObject({ earnedAt: at("2027-01-07", 10), ref: attempts[3]!.id });
    expect(got(r, "clean-part").earnedAt).toBe(MON(11));
    expect(got(r, "first-paper").earnedAt).toBe(MON(10));
    expect(got(r, "prepared").progress).toEqual({ have: 2, need: 5 });
    expect(got(r, "full-set:ocr-h446").progress).toEqual({ have: 1, need: 2 });
  });

  it("marks Athlete milestones once Athlete logs them", () => {
    const athlete: AthleteEvent[] = [
      { id: id(), kind: "morning", at: at("2027-01-05", 7) },
      { id: id(), kind: "workout", at: at("2027-01-05", 17) },
      { id: id(), kind: "night", at: at("2027-01-05", 22) },
    ];
    const r = run({ athlete });
    expect(got(r, "first-workout").earnedAt).toBe(at("2027-01-05", 17));
    expect(got(r, "full-day").earnedAt).toBe(at("2027-01-05", 22));
    expect(got(run({}), "first-workout").earnedAt).toBeNull();
  });

  it("marks quest milestones and never adds XP", () => {
    const sessions = [session(MON(10), 60)];
    const r = run({ sessions, quests: [quest("focus", 1)] });
    expect(got(r, "first-quest").earnedAt).toBe(MON(11));
    expect(r.total).toBe(60 + 5);
  });
});

describe("fresh unlocks", () => {
  const s = session(MON(9), 150); // 150 XP: past level 2 at 120
  const end = MON(11, 30);
  const before = run({ now: MON(8) });

  it("celebrates an achievement and level up earned just now", () => {
    const after = run({ sessions: [s], now: end + MIN });
    const fresh = freshUnlocks(before, after, end + MIN);
    expect(fresh.achievements.map((a) => a.id)).toEqual(expect.arrayContaining(["first-light", "hour-of-power"]));
    expect(after.level.level).toBeGreaterThan(before.level.level);
    expect(fresh.levelUpAt).toBe(end);
  });

  it("does not replay what arrives later, such as a session synced from another device", () => {
    const later = end + 3 * 60 * MIN;
    const fresh = freshUnlocks(before, run({ sessions: [s], now: later }), later);
    expect(fresh.achievements).toEqual([]);
    expect(fresh.levelUpAt).toBeNull();
  });

  it("does not repeat what was already earned", () => {
    const after = run({ sessions: [s], now: end + MIN });
    expect(freshUnlocks(after, after, end + MIN)).toEqual({ achievements: [], levelUpAt: null });
  });
});
