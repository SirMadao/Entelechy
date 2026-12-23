import { describe, expect, it } from "vitest";
import { newId } from "../src/ids";
import { validateRecord } from "../src/records";
import { foldSkills } from "../src/skills";
import { starterPlan } from "../src/skill-plans";
import { AREA_INFO, AREAS, checkAsk, checkWords, feedbackProblem, findQuote, isFiller, measure, measuredMarks, measuredPoints, pace, readReview, speakingRadar, toLines, traits, type Mark, type Measures, type TalkFeedbackBody, type Word } from "../src/speaking";

/** Words at a steady speed; "|2" is a two-second silence. */
function say(text: string, each = 0.4): Word[] {
  let t = 0;
  return text.split(" ").flatMap((w): Word[] => {
    if (w.startsWith("|")) { t += Number(w.slice(1)); return []; }
    const word: Word = [w, t, t + each * 0.8];
    t += each;
    return [word];
  });
}
const M: Measures = { seconds: 60, words: 140, fillers: 0, pauses: 3, stalls: 0, longest: null, habits: [] };

describe("counting a talk (D-092)", () => {
  it("knows a filler from a word", () => {
    for (const w of ["um,", "Uh", "erm...", "er", "Hmm,", "ummm", "mm", "ah"]) expect(isFiller(w), w).toBe(true);
    for (const w of ["her", "am", "hum", "I", "human", "err-on", "a", "m"]) expect(isFiller(w), w).toBe(false);
  });

  it("counts fillers, pace, pauses between sentences and stops inside them", () => {
    const m = measure(say("So, um, I like maps. |1 They are, |1.5 uh, like, old. |0.2 Like me."));
    expect(m).toMatchObject({ words: 10, fillers: 2, pauses: 1, stalls: 1, habits: [{ phrase: "like", count: 3 }] });
    expect(m.longest).toEqual({ at: 3.7, seconds: 1.6 });
    expect(pace({ ...M, words: 300, seconds: 120 })).toBe(150);
    expect(measure([])).toMatchObject({ seconds: 0, words: 0, longest: null });
    expect(pace(measure([]))).toBe(0);
  });

  it("splits the transcript at sentences and long gaps, with times", () => {
    expect(toLines(say("One two. Three |2 four"))).toEqual([{ at: 0, text: "One two." }, { at: 0.8, text: "Three" }, { at: 3.2, text: "four" }]);
    expect(toLines(say("a ".repeat(90).trim())).map((l) => l.text.split(" ").length)).toEqual([40, 40, 10]);
  });

  it("marks against the roadmap's targets and says so", () => {
    expect(measuredMarks(M)).toEqual({ pace: "strong", fillers: "strong", pauses: "strong" });
    expect(measuredMarks({ ...M, words: 200, fillers: 5, pauses: 0 })).toEqual({ pace: "weak", fillers: "weak", pauses: "weak" });
    expect(measuredMarks({ ...M, fillers: 4 }).fillers).toBe("ok");
    const { good, improve } = measuredPoints({ measures: { ...M, fillers: 12 }, lines: [{ at: 0, text: "Hello there." }, { at: 9, text: "Um, so, uh, yes." }] });
    expect(good.map((p) => p.area)).toEqual(["pace", "pauses"]);
    expect(improve).toMatchObject([{ area: "fillers", at: 9, quote: "Um, so, uh, yes." }]);
  });

  it("refuses words that aren't a transcript", () => {
    expect(checkWords(say("fine by me"))).toHaveLength(3);
    for (const bad of [null, {}, [["a", 1]], [["a", 2, 1]], [["", 0, 1]], [["a", Number.NaN, 1]]]) expect(checkWords(bad)).toBeNull();
  });
});

describe("the AI's part", () => {
  const lines = [{ at: 0, text: "I got my first map, um, when I was six." }, { at: 5, text: "It was a bus map." }];
  it("finds a quote, across lines and without its ums, and only if he said it", () => {
    expect(findQuote("It was a bus map", lines)).toBe(5);
    expect(findQuote("first map when I was six. It was", lines)).toBe(0);
    expect(findQuote("I adore bus maps", lines)).toBeNull();
    expect(findQuote("", lines)).toBeNull();
  });

  it("keeps good points, drops made-up quotes and anything malformed", () => {
    const review = readReview({
      marks: { opening: "strong", structure: "weak", clarity: "brilliant", story: "none", ending: "ok" },
      good: [{ area: "opening", text: "You start with a moment.", quote: "“I got my first map, um, when I was six.”" }, { area: "volume", text: "Loud.", quote: "" }],
      improve: [{ area: "ending", text: "It just stops.", quote: "and that is why", say: "“That bus map started everything.”" }, { area: "structure", text: "", quote: "", say: "" }],
    }, lines)!;
    expect(review).toEqual({
      marks: { opening: "strong", structure: "weak", ending: "ok" },
      good: [{ area: "opening", text: "You start with a moment.", quote: "I got my first map, um, when I was six.", at: 0, say: "" }],
      improve: [{ area: "ending", text: "It just stops.", quote: "", at: null, say: "That bus map started everything." }],
    });
    expect(feedbackProblem({ measures: measure(say("a b")), lines, review })).toBeNull();
    for (const bad of [null, "x", {}, { marks: {}, good: [], improve: [] }]) expect(readReview(bad, lines)).toBeNull();
  });

  it("checks what a device asks", () => {
    expect(checkAsk({ title: "Maps", goal: "", lines })).toEqual({ title: "Maps", goal: "", lines });
    for (const bad of [null, { title: "Maps", goal: "", lines: [] }, { title: "Maps", goal: "", lines: [{ at: 0, text: "x".repeat(1300) }] }, { title: 1, goal: "", lines }]) expect(checkAsk(bad)).toBeNull();
  });
});

describe("strengths and weaknesses", () => {
  const talk = (opening: Mark, ending: Mark, fillers = 0): TalkFeedbackBody => ({ measures: { ...M, fillers }, lines: [{ at: 0, text: "Hi." }], review: { marks: { opening, ending }, good: [], improve: [] } });
  it("needs three talks", () => {
    expect(traits([talk("strong", "weak"), talk("strong", "weak")])).toEqual({ of: 2, strengths: [], weaknesses: [] });
  });
  it("counts the last six, with what is changing", () => {
    const t = traits([talk("weak", "strong"), talk("strong", "weak", 9), talk("strong", "weak", 9), talk("strong", "weak", 9), talk("strong", "weak", 9), talk("strong", "ok", 0), talk("strong", "ok", 0)]);
    expect(t.of).toBe(6);
    expect(t.strengths.map((s) => s.area)).toContain("opening");
    expect(t.strengths.find((s) => s.area === "opening")).toMatchObject({ count: 6, of: 6, trend: null });
    expect(t.weaknesses).toMatchObject([{ area: "ending", count: 4, of: 6, trend: "up" }, { area: "fillers", count: 4, of: 6, trend: "up" }]);
  });
  it("still counts talks the AI hasn't read", () => {
    const counted: TalkFeedbackBody = { ...talk("ok", "ok"), review: null };
    expect(traits([counted, counted, counted]).strengths.map((s) => s.area)).toEqual(["pace", "fillers", "pauses"]);
  });
  it("draws every area from the first talk, and leaves out what was never marked", () => {
    const one = speakingRadar([talk("strong", "weak")]);
    const at = (r: typeof one, area: string) => r.areas.find((a) => a.area === area);
    expect(one).toMatchObject({ of: 1, past: null });
    expect(one.areas.map((a) => a.area).sort()).toEqual([...AREAS].sort());
    expect(at(one, "ending")).toMatchObject({ mark: "weak", score: 33 });
    expect(at(one, "opening")).toMatchObject({ mark: "strong", score: 100 });
    expect(at(speakingRadar([{ ...talk("ok", "ok"), review: null }]), "story")).toMatchObject({ mark: null, score: null, marks: [] });
  });
  it("compares the last six talks with the ones before, once there are three", () => {
    const six = Array.from({ length: 6 }, () => talk("ok", "strong")), old = talk("ok", "weak");
    expect(speakingRadar([old, old, ...six]).past).toBeNull();
    const r = speakingRadar([old, old, old, ...six]), i = r.areas.findIndex((a) => a.area === "ending");
    expect([r.of, r.areas[i]!.score, r.past![i]]).toEqual([6, 100, 33]);
  });
  it("points every area at a real step of the plan", () => {
    const goals = starterPlan("speaking", "2027-01-04").steps.map((s) => s.goal);
    for (const a of AREAS) expect(goals).toContain(AREA_INFO[a].step);
  });
});

const T = Date.UTC(2027, 0, 4);
it("is a record that goes when its talk is deleted", () => {
  const talk = newId(), device = newId();
  const rec = (kind: string, body: unknown, createdAt: number) => ({ id: newId(), kind, ref: talk, deviceId: device, createdAt, body });
  const body = { measures: M, lines: [{ at: 0, text: "Hi." }], review: null };
  const records = [rec("talk.set", { title: "Maps", on: "2027-01-04", seconds: 60, score: 5, improve: "", line: "" }, T), rec("talk.feedback", body, T + 1)].map((r) => { const v = validateRecord(r); if (!v.ok) throw new Error(v.problem); return v.record; });
  expect(validateRecord(rec("talk.feedback", { ...body, sound: "x" }, T)).ok).toBe(false);
  expect(validateRecord(rec("talk.feedback", { ...body, lines: [] }, T)).ok).toBe(false);
  expect(foldSkills(records).feedback.get(talk)).toEqual(body);
  expect(foldSkills([...records, validateRecord(rec("skill.delete", {}, T + 2))].map((r) => ("record" in r ? r.record : r)) as never).feedback.size).toBe(0);
});
