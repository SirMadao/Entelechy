import { describe, expect, it } from "vitest";
import { ACTIVITIES, londonInstant } from "../src/chronos";
import { dayKey } from "../src/day";
import { newId } from "../src/ids";
import { subject } from "../src/academy/subjects";
import { BUILT_IN_TESTS } from "../src/sport";
import { LIMITS, renderCalendar } from "../src/nexus/context";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import {
  actionsFromTools, capMicroUsd, checkAction, checkContext, checkWeekFacts, CONTEXT_KINDS, costMicroUsd, describeAction, fromTool,
  mappingFromTool, nexusContext, nexusWorld, NEXUS_TOOLS, nudges, parseCommand, pence, renderContext, resolveClock, resolveDay,
  tidy, topicListFor, weekFacts, weeklySummary, weekStart, type NexusAction,
} from "../src/nexus";

// Thursday 14 January 2027, 10:00 London (GMT).
const NOW = londonInstant("2027-01-14", 10 * 60);
const DEV = newId(NOW);
let n = 0;
const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], createdAt = NOW - 86_400_000 + n++): EntRecord<K> =>
  ({ id: newId(createdAt), kind, ref, deviceId: DEV, createdAt, body });

const records: EntRecord[] = [
  rec("workout.create", newId(NOW), { at: NOW - 3 * 86_400_000, title: "", exercises: [{ name: "Push-ups", sets: [{ reps: 20 }] }] }),
];
const world = nexusWorld(records, NOW);
const plan = (said: string) => parseCommand(said, world);
const only = (said: string) => {
  const p = plan(said);
  expect(p, said).not.toBeNull();
  expect(p!.actions).toHaveLength(1);
  return p!.actions[0]!;
};

describe("Nexus Core understands short commands on the device", () => {
  it("logs sets of an exercise, using Dan's existing name for it", () => {
    const a = only("log 3 sets of 15 pushups");
    expect(a).toEqual({ type: "workout", body: { at: NOW, title: "", exercises: [{ name: "Push-ups", sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }] }] } });
    expect(describeAction(a, world)).toBe("Log workout: Push-ups 3 × 15, today 10:00");
  });

  it("copes with speech: number words, filler and a wake word", () => {
    expect(tidy("Hey Nexus, can you log three sets of fifteen push ups please.")).toBe("log 3 sets of 15 push ups");
    expect(only("Hey Nexus, log three sets of fifteen push ups").type).toBe("workout");
  });

  it("logs weights, holds and several exercises at once", () => {
    const a = only("did 3x10 squats at 20kg and plank for 60 seconds and 20 sit-ups yesterday");
    expect(a.type).toBe("workout");
    const body = (a as Extract<NexusAction, { type: "workout" }>).body;
    expect(body.exercises).toEqual([
      { name: "Squats", sets: [{ reps: 10, kg: 20 }, { reps: 10, kg: 20 }, { reps: 10, kg: 20 }] },
      { name: "Plank", sets: [{ reps: 0, seconds: 60 }] },
      { name: "Sit-ups", sets: [{ reps: 20 }] },
    ]);
    expect(dayKey(body.at)).toBe("2027-01-13");
  });

  it("ticks off stretches", () => {
    expect(only("morning stretch done")).toEqual({ type: "stretch", body: { kind: "morning", at: NOW } });
    const night = only("I did my night stretch yesterday");
    expect(night.type === "stretch" && night.body.kind).toBe("night");
    expect(night.type === "stretch" && dayKey(night.body.at)).toBe("2027-01-13");
  });

  it("plans Chronos blocks with the activity's usual length", () => {
    const a = only("put revision at 4pm tomorrow");
    expect(a).toEqual({ type: "block", body: { activityId: ACTIVITIES[0]!.id, subject: null, start: londonInstant("2027-01-15", 16 * 60), end: londonInstant("2027-01-15", 16 * 60 + 50) } });
    expect(describeAction(a, world)).toBe("Plan Revision, Fri 15 Jan 16:00–16:50");
  });

  it("plans ranges, subjects, lengths and weekdays", () => {
    const maths = only("plan maths revision from 4 to 5:30pm on friday");
    expect(maths.type === "block" && maths.body).toMatchObject({ subject: "AQA Maths", start: londonInstant("2027-01-15", 16 * 60), end: londonInstant("2027-01-15", 17 * 60 + 30) });
    const fm = only("schedule further maths past paper at 2pm tomorrow for 90 minutes");
    expect(fm.type === "block" && fm.body).toMatchObject({ activityId: ACTIVITIES[1]!.id, subject: "Edexcel Further Maths", end: londonInstant("2027-01-15", 15 * 60 + 30) });
    const w = only("schedule a workout at 6 for 45 minutes");
    expect(w.type === "block" && w.body).toMatchObject({ activityId: ACTIVITIES[7]!.id, subject: null, start: londonInstant("2027-01-14", 18 * 60) });
  });

  it("ticks revision, and asks which subject when a topic is in more than one", () => {
    const both = plan("revised integration by parts");
    expect(both!.actions).toEqual([]);
    expect(both!.choose!.length).toBeGreaterThan(1);
    const a = only("revised integration by parts for maths");
    expect(a).toEqual({ type: "revision", body: { subject: "aqa-7357", topic: "H5", on: "2027-01-14" } });
  });

  it("returns null rather than guessing", () => {
    for (const s of ["what's the weather", "how am I doing this week", "put the kettle on at 4", "delete my last workout", ""]) expect(plan(s), s).toBeNull();
  });

  it("reads days and clock times", () => {
    expect(resolveDay("friday", NOW)).toBe("2027-01-15");
    expect(resolveDay("thursday", NOW)).toBe("2027-01-14");
    expect(resolveDay("next thursday", NOW)).toBe("2027-01-21");
    expect(resolveDay("tomorrow", NOW)).toBe("2027-01-15");
    expect(resolveDay("someday", NOW)).toBeNull();
    expect(resolveClock("4pm")).toBe(16 * 60);
    expect(resolveClock("12am")).toBe(0);
    expect(resolveClock("16:30")).toBe(16 * 60 + 30);
    expect(resolveClock("25:00")).toBeNull();
  });
});

describe("What Nexus may do is a short, fixed list", () => {
  it("only ever creates the six record kinds, and checks each like any record", () => {
    expect(checkAction({ type: "block", body: { activityId: ACTIVITIES[0]!.id, subject: null, start: NOW, end: NOW - 1 } }, NOW).ok).toBe(false);
    expect(checkAction({ type: "delete" } as unknown as NexusAction, NOW).ok).toBe(false);
  });

  it("turns the model's tool calls into checked actions", () => {
    const r = actionsFromTools([
      { name: "log_workout", input: { exercises: [{ name: "pushups", sets: [{ reps: 12 }, { reps: 10, kg: 0 }] }], day: "today", time: "08:15" } },
      { name: "plan_block", input: { activity: "Past paper", subject: "OCR Computer Science", day: "2027-01-16", start: "09:00", end: "10:30" } },
      { name: "tick_revision", input: { subject: "aqa-7357", topic: "h5" } },
      { name: "log_match", input: { opponent: "Rovers", minutes: 70, goals: 1, assists: 2, score_for: 3, score_against: 1, day: "yesterday" } },
      { name: "log_result", input: { test: "max push-ups", value: 32 } },
    ], world);
    expect(r.problems).toEqual([]);
    expect(r.actions.map((a) => a.type)).toEqual(["workout", "block", "revision", "match", "result"]);
    expect(r.actions[0]).toEqual({ type: "workout", body: { at: londonInstant("2027-01-14", 8 * 60 + 15), title: "", exercises: [{ name: "Push-ups", sets: [{ reps: 12 }, { reps: 10 }] }] } });
    expect(r.actions[2]).toEqual({ type: "revision", body: { subject: "aqa-7357", topic: "H5", on: "2027-01-14" } });
  });

  it("refuses unknown tools, unknown names, future logs and bad shapes", () => {
    expect(fromTool({ name: "delete_record", input: {} }, world).ok).toBe(false);
    expect(fromTool({ name: "plan_block", input: { activity: "Nap", day: "today", start: "13:00", end: "14:00" } }, world).ok).toBe(false);
    expect(fromTool({ name: "tick_revision", input: { subject: "aqa-7357", topic: "H5", day: "tomorrow" } }, world).ok).toBe(false);
    expect(fromTool({ name: "log_result", input: { test: "juggling", value: 3 } }, world).ok).toBe(false);
    expect(fromTool({ name: "log_workout", input: "3 sets" }, world).ok).toBe(false);
    // A log "at 23:00 today" is not in the future: it is capped at now.
    const late = fromTool({ name: "log_stretch", input: { kind: "night", time: "23:00" } }, world);
    expect(late.ok && late.actions[0]!.type === "stretch" && late.actions[0]!.body.at).toBe(NOW);
  });

  it("offers the model the seven tools, strict, in a fixed order", () => {
    expect(NEXUS_TOOLS.map((t) => t.name)).toEqual(["log_workout", "log_stretch", "plan_block", "tick_revision", "log_match", "log_result", "save_quote", "open_screen"]);
    expect(NEXUS_TOOLS.every((t) => t.strict && (t.input_schema as { additionalProperties: boolean }).additionalProperties === false)).toBe(true);
  });
});

describe("Saving a quote to Athena", () => {
  const save = (said: string) => { const a = parseCommand(said, world)?.actions[0]; return a?.type === "quote" ? [a.body.text, a.body.credit] : null; };
  it("keeps Dan's exact words and who said it", () => {
    expect(save("Hey Nexus, save this quote: We are 3 of One mind by Marcus Aurelius")).toEqual(["We are 3 of One mind", "Marcus Aurelius"]);
    expect(save("save the quote “Know thyself.” — Socrates")).toEqual(["Know thyself.", "Socrates"]);
    expect(save("save this quote the soul is dyed by the thoughts")).toEqual(["the soul is dyed by the thoughts", ""]);
    expect(save("Add quote to Athena: It's a trap")).toEqual(["It's a trap", ""]);
  });
  it("asks for the words when there are none, and leaves other sentences alone", () => {
    expect(parseCommand("save this quote", world)).toMatchObject({ actions: [] });
    expect(save("add a workout at 4pm")).toBeNull();
  });
  it("can only ever make a quote", () => {
    const r = fromTool({ name: "save_quote", input: { text: "Know thyself", credit: "Socrates" } }, world);
    expect(r.ok && r.actions[0]).toMatchObject({ type: "quote", body: { type: "quote", credit: "Socrates" } });
    expect(fromTool({ name: "save_quote", input: { text: " " } }, world).ok).toBe(false);
    const note = r.ok && r.actions[0]!.type === "quote" ? { type: "quote" as const, body: { ...r.actions[0]!.body, type: "note" as const } } : null;
    expect(checkAction(note!, NOW).ok).toBe(false);
  });
});

describe("What may leave the device (R5 level 3, D-030)", () => {
  const PAPER = newId(NOW - 9), ATTEMPT = newId(NOW - 8), SESSION = newId(NOW - 7), DROPPED = newId(NOW - 6);
  const SPRINT = BUILT_IN_TESTS.find((t) => t.name === "30 m sprint")!.id;
  const SECRET = ["knee", "Sam", "Rovers", "Bushido", "dentist", "Raskolnikov", "Salt Archive", "tide returned"];
  const all: EntRecord[] = [
    ...records,
    rec("recovery.create", newId(NOW), { on: "2027-01-13", soreness: 4, energy: 2, note: "knee sore after football" }),
    rec("match.create", newId(NOW), { at: NOW - 86_400_000, opponent: "Rovers", minutes: 60, goals: 1, assists: 0, note: "played with Sam" }),
    rec("quote.create", newId(NOW), { text: "Bushido is the way", author: "" }),
    rec("source.set", newId(NOW), { type: "book", title: "The Salt Archive", author: "", url: "", chapters: 24, folder: null }),
    rec("entry.set", newId(NOW), { type: "character", title: "Raskolnikov", text: "Wants to be found out", source: null, chapter: null, credit: "", folder: null, section: null, favourite: false }),
    rec("entry.set", newId(NOW), { type: "quote", title: "", text: "The tide returned every name", source: null, chapter: null, credit: "", folder: null, section: null, favourite: false }),
    rec("block.create", newId(NOW), { activityId: ACTIVITIES[0]!.id, subject: "AQA Maths", start: NOW + 3_600_000, end: NOW + 2 * 3_600_000 }),
    rec("activity.create", newId(NOW), { name: "Football", colour: "#51deff", kind: "other", defaultMin: 60 }),
    rec("paper.create", PAPER, { subject: "aqa-7357", component: "P1", series: "June 2023", parts: [{ label: "1", marks: 5, topics: ["H5"] }, { label: "2a", marks: 3, topics: ["C2"] }] }),
    rec("attempt.create", ATTEMPT, { paperId: PAPER, condition: "timed", satOn: "2027-01-12" }),
    rec("attempt.marks", ATTEMPT, { marks: { "1": 4, "2a": 1 }, mistakes: { "2a": "slip" } }),
    rec("result.create", newId(NOW), { testId: SPRINT, at: NOW - 5 * 86_400_000, value: 4.8, note: "with Sam, knee sore" }),
    rec("result.create", newId(NOW), { testId: SPRINT, at: NOW - 2 * 86_400_000, value: 4.9 }),
    rec("timer.event", SESSION, { type: "start", at: NOW - 3_600_000, activityId: ACTIVITIES[0]!.id }),
    rec("timer.event", SESSION, { type: "finish", at: NOW - 3_600_000 + 45 * 60_000 }),
    rec("timer.event", DROPPED, { type: "start", at: NOW - 7_200_000 }),
    rec("timer.event", DROPPED, { type: "finish", at: NOW - 6_000_000 }),
    rec("timer.discard", DROPPED, {}),
  ];
  for (const r of all) expect(validateRecord(r).ok, r.kind).toBe(true);

  it("builds the context only from allowlisted kinds", () => {
    for (const k of ["recovery.create", "recovery.edit", "match.create", "match.edit", "quote.create", "board.set", "practice.create", "routine.set", "quest.accept", "source.set", "source.place", "entry.set", "folder.set", "section.set", "reading.set"]) {
      expect(CONTEXT_KINDS).not.toContain(k);
    }
  });

  it("leaves out recovery notes, match details, quotes and anything else not listed", () => {
    const ctx = nexusContext(all, NOW);
    const text = JSON.stringify(ctx) + renderContext(ctx);
    for (const s of SECRET) expect(text).not.toContain(s);
    expect(ctx.activities).toContain("Football");
    expect(ctx.plan).toEqual([{ title: "Revision · AQA Maths", day: "2027-01-14", start: "11:00", end: "12:00" }]);
    expect(ctx.exercises).toEqual(["Push-ups"]);
    expect(ctx.reviseNext.length).toBeGreaterThan(0);
  });

  it("includes past-paper scores, Sanctuary sessions, test bests and last sets as short summaries", () => {
    const ctx = nexusContext(all, NOW);
    expect(ctx.marks).toEqual([{ paper: "AQA Maths P1 · June 2023", day: "2027-01-12", condition: "timed", score: "5/8 (63%)", mistakes: "1 slip" }]);
    expect(ctx.focus).toEqual([{ activity: ACTIVITIES[0]!.name, day: "2027-01-14", start: "09:00", minutes: "45" }]);
    expect(ctx.bests).toContainEqual({ test: "30 m sprint", best: "4.80", latest: "4.90", day: "2027-01-12" });
    expect(ctx.lifts).toEqual([{ exercise: "Push-ups", sets: "20", day: "2027-01-11" }]);
    const text = renderContext(ctx);
    expect(text).toContain("AQA Maths P1 · June 2023 (timed, 2027-01-12): 5/8 (63%); mistakes 1 slip");
    expect(text).toContain("09:00 " + ACTIVITIES[0]!.name + " 45m");
  });

  it("is checked again on the server: exactly these fields, short strings only", () => {
    const ctx = nexusContext(all, NOW);
    expect(checkContext(JSON.parse(JSON.stringify(ctx)))).not.toBeNull();
    expect(checkContext({ ...ctx, notes: ["knee sore"] })).toBeNull();
    expect(checkContext({ ...ctx, activities: ["x".repeat(500)] })).toBeNull();
    expect(checkContext({ ...ctx, plan: [{ ...ctx.plan[0], attendees: "Sam" }] })).toBeNull();
    expect(checkContext({ ...ctx, marks: [{ ...ctx.marks![0], text: "Q1 answer" }] })).toBeNull();
    expect(checkContext({ ...ctx, bests: [{ ...ctx.bests![0], note: "with Sam" }] })).toBeNull();
    expect(checkContext({ ...ctx, focus: Array(LIMITS.focus + 1).fill(ctx.focus![0]) })).toBeNull();
    const { exams: _e, ...missing } = ctx;
    expect(checkContext(missing)).toBeNull();
    // A cached older app sends no marks, focus, bests or lifts: still accepted.
    const { marks: _m, focus: _f, bests: _b, lifts: _l, ...older } = ctx;
    expect(checkContext(older)).not.toBeNull();
  });
});

describe("Google Calendar events, added on the Worker (D-062)", () => {
  const at = (day: string, h: number) => londonInstant(day, h * 60);
  it("lists titles and times only, leaving out Chronos's own blocks", () => {
    const text = renderCalendar([
      { title: "Work", start: at("2027-01-15", 9), end: at("2027-01-15", 17), allDay: false, blockId: null },
      { title: "Revision · AQA Maths", start: at("2027-01-15", 18), end: at("2027-01-15", 19), allDay: false, blockId: newId(NOW) },
      { title: "Mum's birthday", start: Date.parse("2027-01-16T00:00:00Z"), end: Date.parse("2027-01-17T00:00:00Z"), allDay: true, blockId: null },
    ], NOW);
    expect(text).toBe("Google Calendar events 2027-01-14 to 2027-01-17 (Dan's other commitments, e.g. work): 2027-01-15 09:00-17:00 Work; 2027-01-16 all day Mum's birthday.");
  });
  it("never calls a day clear when Google is not connected or could not be read", () => {
    expect(renderCalendar(null, NOW)).toContain("not connected");
    expect(renderCalendar("failed", NOW)).toContain("rather than calling a day clear");
    expect(renderCalendar([], NOW)).toContain(": none.");
  });
});

describe("Cost and the £2 cap (D-021)", () => {
  it("prices Claude Sonnet 5.5 per token, with no long-prompt step", () => {
    expect(costMicroUsd({ input_tokens: 1000, output_tokens: 100 })).toBe(3000);
    expect(costMicroUsd({ input_tokens: 100_001, output_tokens: 0 })).toBe(200_002);
  });

  it("converts the cap pessimistically, so it trips early rather than late", () => {
    expect(capMicroUsd()).toBe(2_352_941);
    expect(pence(capMicroUsd())).toBeLessThanOrEqual(200);
    expect(pence(1)).toBe(1);
  });

  it("a typical command costs about 1–2p", () => {
    expect(pence(costMicroUsd({ input_tokens: 4000, output_tokens: 600 }))).toBe(2);
  });
});

describe("Paper mapping drafts (D-027)", () => {
  const spec = subject("aqa-7357")!;
  it("sends only topics the paper can examine", () => {
    const list = topicListFor(spec, "P1");
    expect(list).toContain("H5: Integration by substitution and by parts");
    expect(list.split("\n").length).toBeLessThan(spec.topics.length);
  });

  it("turns the model's mapping into grid rows and flags anything unusable", () => {
    const d = mappingFromTool({ parts: [
      { label: "1", marks: 3, topics: ["h5"] },
      { label: "2(a)", marks: 4, topics: ["H5", "ZZ9"] },
      { label: "2(a)", marks: 4, topics: ["H5"] },
      { label: "3", marks: 99, topics: ["nope"] },
    ] }, spec, "P1");
    expect(d.rows.map((r) => [r.q, r.part, r.marks, r.topics])).toEqual([["1", "", "3", ["H5"]], ["2", "a", "4", ["H5"]], ["3", "", "", []]]);
    expect(d.problems.length).toBe(3);
    expect(mappingFromTool(null, spec, "P1").rows).toEqual([]);
  });
});

describe("Weekly review and nudges", () => {
  const MON = "2027-01-11";
  const facts = weekFacts({
    from: MON,
    focusByDay: new Map([["2027-01-11", 90 * 60_000], ["2027-01-13", 150 * 60_000], ["2027-01-20", 60 * 60_000]]),
    blocks: [{ id: "a", start: londonInstant(MON, 600) }, { id: "b", start: londonInstant("2027-01-12", 600) }],
    kept: ["a"],
    paperDays: ["2027-01-12"],
    tickDays: ["2027-01-11", "2027-01-11", "2026-12-01"],
    athlete: [{ id: "w", kind: "workout", at: londonInstant(MON, 18 * 60) }, { id: "m", kind: "morning", at: londonInstant("2027-01-12", 420) }],
    xp: { gained: 330, levelBefore: 4, levelAfter: 5 },
    neglected: ["Vectors", "Proof", "Hashing", "Extra"],
    exams: [{ name: "Edexcel Further Maths CP1", day: "2027-05-12" }, { name: "Old", day: "2026-06-01" }],
    today: "2027-01-14",
  });

  it("works out the week's figures", () => {
    expect(weekStart("2027-01-14")).toBe(MON);
    expect(facts).toMatchObject({ to: "2027-01-17", focusMinutes: 240, focusDays: 2, bestDay: { day: "2027-01-13", minutes: 150 }, blocksPlanned: 2, blocksKept: 1, papersLogged: 1, topicsRevised: 2, workouts: 1, morningStretches: 1 });
    expect(facts.neglected).toHaveLength(3);
    expect(facts.nextExam).toEqual({ name: "Edexcel Further Maths CP1", day: "2027-05-12", daysAway: 118 });
    expect(checkWeekFacts(JSON.parse(JSON.stringify(facts)))).not.toBeNull();
    expect(checkWeekFacts({ ...facts, journal: "x" })).toBeNull();
  });

  it("writes a plain summary with no AI", () => {
    const lines = weeklySummary(facts);
    expect(lines[0]).toBe("4h 00m of focus across 2 days, most on Wednesday (2h 30m).");
    expect(lines).toContain("+330 XP, level 4 → 5.");
    expect(lines.join(" ")).not.toMatch(/streak|should have|failed/i);
  });

  const habit = [1, 2, 3].map((d) => ({ id: `n${d}`, kind: "night" as const, at: NOW - d * 86_400_000 }));
  const base = { now: NOW, minute: 21 * 60 + 15, shown: [], athlete: habit, topTopic: "Vectors", nextExam: { name: "CP1", day: "2027-02-01" }, studyBlocksToday: 0, focusMinutesToday: 0 };

  it("nudges gently, only about existing habits, at most twice a day and never late", () => {
    expect(nudges(base).map((x) => x.text)).toEqual(["Night stretch is still open, if you want it."]);
    expect(nudges({ ...base, minute: 23 * 60 })).toEqual([]);
    expect(nudges({ ...base, minute: 7 * 60 })).toEqual([]);
    expect(nudges({ ...base, athlete: habit.slice(0, 2) })).toEqual([]);
    expect(nudges({ ...base, shown: ["2027-01-14:night"] })).toEqual([]);
    expect(nudges({ ...base, shown: ["a", "b"] })).toEqual([]);
    const midday = nudges({ ...base, minute: 13 * 60 });
    expect(midday[0]!.text).toBe("CP1 is 18 days out. Vectors tops Revise next, if you want a block.");
    expect(nudges({ ...base, minute: 13 * 60, focusMinutesToday: 30 })).toEqual([]);
  });
});

describe('"Hey Nexus"', async () => {
  const { splitWake, saidFromUrl } = await import("../src/nexus");
  it("hears the wake phrase, near-misses included, and keeps what follows", () => {
    expect(splitWake("hey nexus log 3 sets of push-ups")).toEqual({ woke: true, command: "log 3 sets of push-ups" });
    expect(splitWake("Hey Nexus,")).toEqual({ woke: true, command: "" });
    expect(splitWake("ok lexus put revision at 4pm")).toEqual({ woke: true, command: "put revision at 4pm" });
    expect(splitWake("yo nexus what's next")).toEqual({ woke: true, command: "what's next" });
    expect(splitWake("Yooo Nexus, start a focus block")).toEqual({ woke: true, command: "start a focus block" });
    expect(splitWake("you nexus").woke).toBe(true);
    expect(splitWake("the next bus is late").woke).toBe(false);
    expect(splitWake("nexus is cool").woke).toBe(false);
  });
  it("reads a command handed over by an iPhone Shortcut", () => {
    expect(saidFromUrl("https://e.example/#/nexus?said=log%203%20sets%20of%20push-ups")).toBe("log 3 sets of push-ups");
    expect(saidFromUrl("https://e.example/?said=hi#/cockpit")).toBe("hi");
    expect(saidFromUrl("https://e.example/#/cockpit")).toBeNull();
  });
});

describe("Nexus's voice (D-022)", async () => {
  const { NEXUS_SYSTEM } = await import("../src/nexus");
  it("speaks like a butler: sir in replies, Daniel in greetings", () => {
    expect(NEXUS_SYSTEM).toContain('"sir" in your replies');
    expect(NEXUS_SYSTEM).toContain('"Daniel" only when greeting him');
  });
});
