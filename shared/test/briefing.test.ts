import { describe, expect, it } from "vitest";
import { ACTIVITIES, londonInstant } from "../src/chronos";
import { newId } from "../src/ids";
import { answerQuestion, briefingDue, dayBriefing, dayFacts, parseCommand, nexusWorld, parseQuestion, spokenTime, type Calendar, type CalendarItem } from "../src/nexus";
import type { EntRecord } from "../src/records";

// Thursday 14 January 2027: no built-in exam is within 28 days.
const DAY = "2027-01-14";
const at = (h: number, m = 0, day = DAY) => londonInstant(day, h * 60 + m);
const event = (title: string, start: number, mins = 60): CalendarItem => ({ title, start, end: start + mins * 60_000, allDay: false, blockId: null });
const block = (activity: number, subject: string | null, start: number, mins = 50): EntRecord =>
  ({ id: newId(start), kind: "block.create", ref: newId(start), deviceId: newId(start), createdAt: at(1), body: { activityId: ACTIVITIES[activity]!.id, subject, start, end: start + mins * 60_000 } });
const facts = (now: number, calendar: Calendar = [], records: EntRecord[] = []) => dayFacts(records, calendar, now);
const ask = (said: string, f: ReturnType<typeof facts>) => {
  const q = parseQuestion(said, f.now);
  expect(q, said).not.toBeNull();
  return answerQuestion(q!, f).reply;
};

describe("Nexus says times as a person would", () => {
  it("adds am or pm only where the hour alone could mislead", () => {
    expect([at(13, 40), at(9), at(7), at(20, 30), at(12), at(0, 5)].map(spokenTime)).toEqual(["1:40", "9", "7 am", "8:30 pm", "12", "12:05 am"]);
  });
});

describe("The day's briefing", () => {
  it("greets Daniel and names what is ahead, from Google and Chronos together", () => {
    expect(dayBriefing(facts(at(8), [event("Maths", at(13, 40))]))).toBe("Good morning, Daniel. You've got Maths at 1:40.");
    expect(dayBriefing(facts(at(14), [event("Work", at(17))], [block(0, "AQA Maths", at(15))]))).toBe("Good afternoon, Daniel. You've got AQA Maths revision at 3, then Work at 5.");
  });

  it("says what is on now, and names at most three things before counting the rest", () => {
    const five = [9, 10, 11, 12, 13].map((h) => event(`E${h}`, at(h), 30));
    expect(dayBriefing(facts(at(8), five))).toContain("E9 at 9, then E10 at 10, then E11 at 11, and two more after that.");
    expect(dayBriefing(facts(at(9, 10), [event("Work", at(9), 480)]))).toBe("Good morning, Daniel. Work is on until 5. Nothing after that.");
  });

  it("never calls the day clear when Google could not be read", () => {
    expect(dayBriefing(facts(at(8), "failed"))).toBe("Good morning, Daniel. Nothing on your Chronos plan. I couldn't reach your Google Calendar, so there may be more.");
    for (const c of ["failed", null] as const) for (const q of ["what's on today", "what have I got tomorrow", "what's next"]) expect(ask(q, facts(at(8), c)), q).not.toMatch(/clear|nothing else/i);
    expect(ask("what have I got tomorrow", facts(at(8)))).toBe("Tomorrow is clear, sir.");
  });

  it("does not repeat Chronos blocks that were copied to Google", () => {
    const copy = { ...event("Revision · AQA Maths", at(15)), blockId: newId(1) };
    expect(facts(at(8), [copy], [block(0, "AQA Maths", at(15))]).on(DAY)).toHaveLength(1);
  });

  it("mentions a close exam, and one topic only when no study is planned", () => {
    const may = londonInstant("2027-05-10", 9 * 60);
    expect(dayBriefing(facts(may))).toMatch(/is 2 days away\. If you revise one thing, make it .+\.$/);
    expect(dayBriefing(facts(may, [], [block(0, "AQA Maths", londonInstant("2027-05-10", 15 * 60))]))).not.toContain("revise one thing");
  });

  it("puts all-day events on the right London day in summer", () => {
    const trip = { title: "Trip", start: Date.parse("2027-07-02T00:00:00Z"), end: Date.parse("2027-07-03T00:00:00Z"), allDay: true, blockId: null };
    const f = facts(londonInstant("2027-07-01", 9 * 60), [trip]);
    expect([f.on("2027-07-01").length, f.on("2027-07-02").length, f.on("2027-07-03").length]).toEqual([0, 1, 0]);
  });
});

describe("The weekly routine in the briefing", () => {
  // Thursday is 3. Made-up slots; ACTIVITIES are matched by name so the order can change.
  const id = (name: string) => ACTIVITIES.find((a) => a.name === name)!.id;
  const slot = (start: number, title: string, activity: string | null = null, subject: string | null = null) => ({ start, end: start + 50, title, activityId: activity && id(activity), subject });
  const slots = [
    slot(350, "Morning stretch", "Morning stretch"), slot(420, "Leg day", "Workout"), slot(540, "Breakfast"), slot(600, "Maths revision", "Revision", "AQA Maths"),
    slot(700, "Physics lessons"), slot(840, "Free period", "Revision", "AQA Maths"), slot(1080, "Scales", "Piano"),
  ];
  const record = (kind: string, body: unknown, n: number) => ({ id: newId(n), kind, ref: newId(n), deviceId: newId(n), createdAt: at(1), body }) as EntRecord;
  const template = record("template.day", { dow: 3, slots }, 1);
  const copied = slots.filter((s) => s.activityId).map((s, i) => record("block.create", { activityId: s.activityId, subject: s.subject, start: at(0, s.start), end: at(0, s.end) }, 10 + i));

  it("names training, lessons and practice, and counts the study sessions", () => {
    expect(dayBriefing(facts(at(5, 45), [], [template, ...copied]))).toBe(
      "Good morning, Daniel. On your routine today: Leg day at 7 am, Physics lessons at 11:40 and Scales at 6, plus two study sessions from 10.");
    expect(dayBriefing(facts(at(8), [event("Dentist", at(16))], [template, ...copied]))).toBe(
      "Good morning, Daniel. You've got Dentist at 4. Then there's your routine: Physics lessons at 11:40 and Scales at 6, plus two study sessions from 10.");
  });

  it("says nothing of the routine on a day it was not copied to, so no lessons in the holidays", () => {
    expect(briefingDue(facts(at(8), [], [template]), [])).toBeNull();
    // Stretching and training at the usual times is not the routine.
    expect(dayBriefing(facts(at(5, 45), [], [template, ...copied.slice(0, 2)]))).toBe("Good morning, Daniel. You've got Morning stretch at 5:50 am, then Workout at 7 am.");
  });

  it("drops a lesson when something else is on then, and answers questions with the rest", () => {
    const f = facts(at(8), [event("Trip", at(11), 120)], [template, ...copied]);
    expect(dayBriefing(f)).not.toContain("Physics");
    expect(ask("what's next", facts(at(11), [], [template, ...copied]))).toBe("Physics lessons at 11:40, sir.");
    expect(briefingDue(facts(at(11, 32), [], [template, ...copied]), [`${DAY}:day`])!.text).toBe("Physics lessons in eight minutes, sir.");
  });
});

describe("Questions answered on the device", () => {
  const f = facts(at(10), [event("Maths", at(13, 40)), event("Work", at(17), 180), event("Dentist", at(9, 0, "2027-01-15"))]);
  it("answers the ones Dan asks most", () => {
    expect(ask("Hey Nexus, what's next?", f)).toBe("Maths at 1:40, sir.");
    expect(ask("What have I got tomorrow?", f)).toBe("Tomorrow: Dentist at 9, sir.");
    expect(ask("what do I have on friday", f)).toBe("Tomorrow: Dentist at 9, sir.");
    expect(ask("what have I got tonight", f)).toBe("This evening: Work at 5, sir.");
    expect(ask("what's on today", f)).toBe("Today: Maths at 1:40, then Work at 5, sir.");
    expect(ask("good morning Nexus", f)).toContain("Good morning, Daniel. You've got Maths at 1:40");
    expect(ask("what time is it", f)).toBe("10 am, sir.");
    expect(ask("when's my next exam", f)).toMatch(/ is \d+ days away, sir\.$/);
  });

  it("ends the conversation when Dan has finished", () => {
    for (const s of ["that's all", "never mind", "good night"]) expect(answerQuestion(parseQuestion(s, f.now)!, f).end, s).toBe(true);
    expect(answerQuestion(parseQuestion("thanks", f.now)!, f).end).toBeUndefined();
  });

  it("leaves everything else alone: other questions, days not read yet, and commands", () => {
    for (const s of ["what's the weather today", "how am I doing this week", "what did I do yesterday", "what have I got next wednesday", "what's on wednesday", "am I free to see Sam tomorrow", "what have I got to revise for maths tomorrow", ""])
      expect(parseQuestion(s, f.now), s).toBeNull();
    const world = nexusWorld([], f.now);
    for (const s of ["morning stretch done", "put revision at 4pm tomorrow"]) {
      expect(parseCommand(s, world), s).not.toBeNull();
      expect(parseQuestion(s, f.now), s).toBeNull();
    }
  });
});

describe("Briefings nobody asked for", () => {
  it("gives the day once, then a heads-up before each thing starts", () => {
    const cal = [event("Maths", at(13, 40))];
    const first = briefingDue(facts(at(8), cal), [])!;
    expect(first.id).toBe(`${DAY}:day`);
    expect(briefingDue(facts(at(8, 5), cal), [first.id])).toBeNull();
    const soon = briefingDue(facts(at(13, 30), cal), [first.id])!;
    expect(soon.text).toBe("Maths in ten minutes, sir.");
    expect(briefingDue(facts(at(13, 33), cal), [first.id, soon.id])).toBeNull();
  });

  it("looks ahead to tomorrow in the evening", () => {
    const cal = [event("Work", at(9, 0, "2027-01-15")), event("Gym", at(18, 0, "2027-01-15"))];
    expect(briefingDue(facts(at(20, 30), cal), [])!.text).toBe("Good evening, Daniel. Tomorrow opens with Work at 9, with one more to follow.");
    expect(briefingDue(facts(at(23), cal), [])).toBeNull();
    expect(briefingDue(facts(at(4), cal), [])).toBeNull();
  });

  it("stays silent when there is nothing to report", () => {
    for (const h of [8, 13, 21]) for (const c of [[], null, "failed"] as Calendar[]) expect(briefingDue(facts(at(h), c), [])).toBeNull();
  });
});
