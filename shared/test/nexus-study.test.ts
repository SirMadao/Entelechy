import { describe, expect, it } from "vitest";
import { ACTIVITIES, foldActivities, londonInstant } from "../src/chronos";
import { newId } from "../src/ids";
import { answerStudyQuestion, checkContext, checkHistory, followUp, nexusContext, nexusWorld, parseCommand, parseQuestion, parseStudyQuestion, renderContext, studyContext, studyFacts, type Asked, type StudyInput } from "../src/nexus";
import { foldSkills } from "../src/skills";
import { starterPlan } from "../src/skill-plans";
import type { Track } from "../src/tracks";
import type { EntRecord } from "../src/records";

// Thursday 14 January 2027, 15:00. The week began on Monday 11 January.
const at = (day: string, h: number, m = 0) => londonInstant(day, h * 60 + m);
const NOW = at("2027-01-14", 15);
const all = foldActivities([]).all;
const act = (name: string) => ACTIVITIES.find((a) => a.name === name)!.id;
let n = 1;
const session = (day: string, h: number, mins: number, activity: string, subject: string | null = null, state = "finished"): StudyInput["sessions"][number] => {
  const from = at(day, h);
  return {
    id: newId(n++), activityId: act(activity), plannedMin: null, subject, state, confirmed: false, discarded: false,
    events: state === "finished" ? [{ type: "start", at: from }, { type: "finish", at: from + mins * 60_000 }] : [{ type: "start", at: from }],
  } as unknown as StudyInput["sessions"][number];
};
const MATHS = "AQA Maths";
const FM = "Edexcel Further Maths";
const sessions = [
  session("2027-01-05", 9, 60, "Revision", MATHS), session("2027-01-08", 9, 90, "Revision", MATHS),
  session("2027-01-11", 9, 60, "Revision", MATHS), session("2027-01-12", 9, 90, "Past paper", MATHS),
  session("2027-01-12", 18, 45, "Revision", FM), session("2027-01-13", 18, 20, "Piano"), session("2027-01-14", 9, 30, "Revision"),
];
const track = (skill: "piano" | "chess", start: string, passedAt: number[] = []): Track => {
  const body = starterPlan(skill, start);
  return { ...body, id: newId(n++), passedAt: body.steps.map((_, i) => passedAt[i] ?? null) };
};
const facts = (over: Partial<StudyInput> = {}) => studyFacts({ now: NOW, sessions, activities: all, blocks: [], skills: foldSkills([]), tracks: [], ...over });
const ask = (said: string, f = facts()) => {
  const q = parseStudyQuestion(said, NOW, all);
  expect(q, said).not.toBeNull();
  return answerStudyQuestion(q!, f).reply;
};

describe("Nexus answers questions about study time on the device", () => {
  it("says how long, for a subject and a time", () => {
    const week = "2 hours 30 minutes of Maths this week, sir. Further Maths is another 45 minutes. Another 30 minutes has no subject set.";
    for (const s of ["How much maths did I do this week?", "hey Nexus, how much maths have I done this week", "how long did I spend on maths this week", "how many hours of maths have I done", "how much time have I spent revising maths this week, sir"]) expect(ask(s), s).toBe(week);
    expect(ask("how much further maths did I do on Tuesday")).toBe("45 minutes of Further Maths on Tuesday, sir.");
    expect(ask("how much maths did I do last week")).toBe("2 hours 30 minutes of Maths last week, sir.");
    expect(ask("how long did I practise piano yesterday")).toBe("20 minutes of Piano yesterday, sir.");
    expect(ask("how long did I spend on past papers this month")).toBe("1 hour 30 minutes of past papers this month, sir.");
  });

  it("adds up study without counting practice as study", () => {
    expect(ask("how much did I study this week")).toBe("3 hours 45 minutes of study this week, sir. Most of it was Maths, at 2 hours 30 minutes. Practice adds 20 minutes.");
    expect(ask("how long have I worked today")).toBe("30 minutes of focus today, sir.");
  });

  it("says so plainly when there is nothing, and mentions time that has no subject", () => {
    expect(ask("how much chess did I do today")).toBe("No Chess on the timer today yet, sir.");
    expect(ask("how much computer science did I do yesterday")).toBe("No Computer Science on the timer yesterday, sir.");
    expect(ask("how much computer science have I done today")).toBe("No Computer Science on the timer today yet, sir. Though 30 minutes of study has no subject set.");
  });

  it("counts a session that is still running", () => {
    expect(ask("how long have I studied today", facts({ sessions: [session("2027-01-14", 14, 0, "Revision", MATHS, "running")] }))).toBe("1 hour of study today, sir.");
  });

  it("splits a week, and compares with last week only up to the same moment", () => {
    expect(ask("what did I study last week")).toBe("Last week: 2 hours 30 minutes of Maths, sir.");
    expect(ask("what have I studied the most this week")).toBe("This week: 2 hours 30 minutes of Maths, 45 minutes of Further Maths, 30 minutes of study with no subject set and 20 minutes of Piano, sir.");
    // Friday's 90 minutes last week had not happened by Thursday at 15:00.
    expect(ask("am I doing more maths than last week")).toBe("2 hours 30 minutes of Maths so far this week, sir, against 1 hour by this point last week.");
    expect(ask("how does this week compare to last week")).toContain("against 1 hour by this point last week.");
  });

  it("leaves everything it is not sure of alone", () => {
    for (const s of [
      "how much maths do I have today", "how much maths have I got to do", "how long is my maths exam", "how much did I spend today", "how much time do I have today", "how much maths should I do",
      "how much did I run this week", "how many workouts did I do", "how long until my maths exam", "how much did I sleep last night", "what did I do yesterday", "how am I doing this week", "put maths at 4pm tomorrow", "how much maths did Sam do", "",
    ]) expect(parseStudyQuestion(s, NOW, all), s).toBeNull();
  });

  it("is not mistaken for a command or another question", () => {
    const world = nexusWorld([], NOW);
    for (const s of ["how much maths did I do this week", "how much revision did I do today", "how's my piano going", "what should I practise", "what's next in chess", "how long did I practise chess", "what did I revise yesterday"]) {
      expect(parseCommand(s, world), s).toBeNull();
      expect(parseQuestion(s, NOW), s).toBeNull();
      expect(parseStudyQuestion(s, NOW, all), s).not.toBeNull();
    }
  });
});

describe("Nexus answers questions about Skills on the device", () => {
  const game = (on: string, platform: string, rating: number): EntRecord => ({ id: newId(n++), kind: "game.set", ref: newId(n++), deviceId: newId(n++), createdAt: at(on, 20), body: { on, platform, control: "Rapid", rating, result: "win", mistake: "Loose pieces" } }) as EntRecord;
  const f = facts({
    tracks: [track("piano", "2027-01-04", [at("2027-01-07", 18)]), track("chess", "2027-01-18")],
    skills: foldSkills([game("2027-01-02", "Chess.com", 1180), game("2027-01-09", "Chess.com", 1204), game("2027-01-03", "Lichess", 1500)]),
  });
  it("says how a skill is going, and what is next", () => {
    expect(ask("how's my piano going", f)).toBe("Step 2 of 12, sir, with one test passed. 20 minutes of practice this week.");
    expect(ask("what level am I at piano", f)).toBe("Step 2 of 12, sir, with one test passed.");
    const piano = "Piano, step 2: Steady beat. Play C to G with a click at 60 bpm. The test: Stay with the click for 16 beats, twice.";
    expect(ask("what's next in piano", f)).toBe(piano);
    // Chess has not started, so piano is the only open step.
    expect(ask("what should I practise next?", f)).toBe(piano);
    expect(ask("how's my chess going", f)).toBe("Your chess plan starts on Monday 18 January, sir. Your latest rating is 1204 in Chess.com Rapid.");
    expect(ask("how are my skills", f)).toBe("Piano on step 2 of 12, chess starting on Monday 18 January, no plan for electronics yet, no plan for public speaking yet and no plan for philosophy yet, sir.");
  });
  it("gives the latest rating of each kind", () => {
    expect(ask("what's my chess rating", f)).toBe("1204 in Chess.com Rapid and 1500 in Lichess Rapid, sir.");
    expect(ask("what's my chess rating")).toBe("No chess rating logged yet, sir.");
  });

  it("sends the language layer totals and plan steps, and none of what Dan writes", () => {
    const secret: EntRecord = { id: newId(n++), kind: "skill.session", ref: sessions[5]!.id, deviceId: newId(n++), createdAt: NOW, body: { skill: "piano", track: null, step: null, note: "SECRET" } } as EntRecord;
    const context = { ...nexusContext([], NOW), ...studyContext(facts({ tracks: [track("piano", "2027-01-04")], skills: foldSkills([secret, game("2027-01-09", "Chess.com", 1204)]) })) };
    expect(checkContext(context)).not.toBeNull();
    expect(checkContext({ ...context, skills: [{ ...context.skills[0], note: "x" }] })).toBeNull();
    const text = renderContext(context);
    expect(text).toContain("AQA Maths 0 / 150 / 150 / 150");
    expect(text).toContain("Piano, step 1 of 12, 0 passed: Find C");
    expect(text).not.toMatch(/SECRET|Loose pieces/);
  });
});

describe("Follow-ups", () => {
  const asked = (said: string): Asked => ({ about: "study", q: parseStudyQuestion(said, NOW, all)! });
  const then = (first: string, said: string) => { const q = followUp(said, asked(first), NOW, all); return q?.about === "study" ? answerStudyQuestion(q.q, facts()).reply : null; };
  it("keep the last question and change one thing", () => {
    expect(then("how much maths did I do this week", "and last week?")).toBe("2 hours 30 minutes of Maths last week, sir.");
    expect(then("how much maths did I do on Tuesday", "what about further maths?")).toBe("45 minutes of Further Maths on Tuesday, sir.");
    expect(then("what did I study this week", "and yesterday")).toBe("Yesterday: 20 minutes of Piano, sir.");
    expect(then("how's my piano going", "and chess?")).toContain("no plan for chess yet");
  });
  it("are not guessed at", () => {
    for (const s of ["last week", "and the weather?", "what about Sam", "and", "put chess at 4pm"]) expect(followUp(s, asked("how much maths did I do this week"), NOW, all), s).toBeNull();
  });
  it("history sent on is a few short turns and nothing else", () => {
    const turn = { said: "a", reply: "b" };
    expect(checkHistory(undefined)).toEqual([]);
    expect(checkHistory([turn, turn])).toHaveLength(2);
    for (const bad of [[turn, turn, turn, turn], [{ ...turn, role: "system" }], [{ said: "a", reply: "" }], [{ said: "a", reply: "x".repeat(1001) }], "x"]) expect(checkHistory(bad)).toBeNull();
  });
});

