import { describe, expect, it } from "vitest";
import { foldActivities, londonInstant } from "../src/chronos";
import { findTodos, parseDeed, sayTodos } from "../src/nexus";
import type { Todo } from "../src/todos";

// Thursday 14 January 2027, 15:00. The week began on Monday 11 January.
const NOW = londonInstant("2027-01-14", 15 * 60);
const activities = foldActivities([]).active;
const deed = (said: string) => parseDeed(said, NOW, activities);
const start = (said: string) => {
  const d = deed(said);
  if (d?.ask !== "timer.start") throw new Error(`${said}: ${JSON.stringify(d)}`);
  return [d.activity?.name ?? null, d.subject, d.minutes, d.pomodoro];
};
const todo = (title: string, on = "2027-01-14", list: "day" | "week" = "day", doneAt: number | null = null): Todo => ({ id: title, title, on, list, doneAt, createdAt: 1 });

describe("everyday actions said to Nexus (D-090)", () => {
  it("adds a to-do in Dan's own words, on the day he says", () => {
    const today = { ask: "todo.add", list: "day", on: "2027-01-14", reminder: false };
    expect(deed("Add milk to my to-do list")).toEqual({ ...today, title: "Milk" });
    expect(deed("Hey Nexus, add email Mr Jones about UCAS to my list.")).toEqual({ ...today, title: "Email Mr Jones about UCAS" });
    expect(deed("Can you add a to-do to buy 2 pens")).toEqual({ ...today, title: "Buy 2 pens" });
    expect(deed("put wash kit on tomorrow's list")).toEqual({ ...today, title: "Wash kit", on: "2027-01-15" });
    expect(deed("add finish coursework to my to do list for Monday")).toEqual({ ...today, title: "Finish coursework", on: "2027-01-18" });
    expect(deed("add ring gran tomorrow to my list")).toEqual({ ...today, title: "Ring gran", on: "2027-01-15" });
    expect(deed("add tidy room to this week's list")).toEqual({ ...today, title: "Tidy room", list: "week", on: "2027-01-11" });
    expect(deed("add tidy room to my list for next week")).toEqual({ ...today, title: "Tidy room", list: "week", on: "2027-01-18" });
    expect(deed("remind me to take my boots tomorrow")).toEqual({ ...today, title: "Take my boots", on: "2027-01-15", reminder: true });
    expect(deed("remind me to call at 5pm")).toBeNull();
  });

  it("reads a list and ticks one off", () => {
    for (const said of ["what's on my to-do list?", "Read me my list", "what's on today's list", "What's left today?", "what are my to-dos"]) expect(deed(said), said).toEqual({ ask: "todo.list", list: "day", on: "2027-01-14" });
    expect(deed("what's on my list for this week")).toEqual({ ask: "todo.list", list: "week", on: "2027-01-11" });
    expect(deed("tick off milk")).toEqual({ ask: "todo.tick", title: "milk", sure: false });
    expect(deed("tick milk off my list")).toMatchObject({ title: "milk", sure: true });
    expect(deed("I've done the washing")).toMatchObject({ title: "the washing", sure: false });

    const list = [todo("Buy milk"), todo("Buy pens", "2027-01-12"), todo("Wash kit", "2027-01-15"), todo("Essay", "2027-01-11", "week"), todo("Ring gran", "2027-01-14", "day", NOW - 1000)];
    expect(findTodos("milk", list, NOW)).toMatchObject({ exact: false, found: [{ title: "Buy milk" }] });
    expect(findTodos("buy", list, NOW).found).toHaveLength(2);
    expect(findTodos("the essay", list, NOW)).toMatchObject({ exact: true, found: [{ title: "Essay" }] });
    expect(findTodos("wash kit", list, NOW).found).toEqual([]);
    expect(sayTodos(list, "day", "2027-01-14", NOW)).toBe("Two left on today's list, sir: Buy milk and Buy pens.");
    expect(sayTodos(list, "day", "2027-01-15", NOW)).toBe("One left on tomorrow's list, sir: Wash kit.");
    expect(sayTodos([], "day", "2027-01-14", NOW)).toBe("Today's list is empty, sir.");
    expect(sayTodos([todo("A", "2027-01-14", "day", NOW - 1)], "day", "2027-01-14", NOW)).toMatch(/^Today's list is done, sir\./);
  });

  it("starts the timer on what he names, for as long as he says", () => {
    expect(start("start a focus session")).toEqual([null, null, undefined, false]);
    expect(start("start maths for 45 minutes")).toEqual([null, "AQA Maths", 45, false]);
    expect(start("start further maths for forty five minutes")).toEqual([null, "Edexcel Further Maths", 45, false]);
    expect(start("Start a 50 minute FM session")).toEqual([null, "Edexcel Further Maths", 50, false]);
    expect(start("start revising computer science for an hour and a half")).toEqual([null, "OCR Computer Science", 90, false]);
    expect(start("start a maths past paper for 1 hour 30")).toEqual(["Past paper", "AQA Maths", 90, false]);
    expect(start("start practising piano for half an hour")).toEqual(["Piano", null, 30, false]);
    expect(start("start speaking practice")).toEqual(["Public speaking", null, undefined, false]);
    expect(start("start a maths pomodoro")).toEqual([null, "AQA Maths", 25, true]);
    expect(start("start a stopwatch")).toEqual([null, null, null, false]);
    expect(start("focus for 2 hours")).toEqual([null, null, 120, false]);
    for (const said of ["start a fight", "start dinner", "start maths at 4pm", "focus on what matters", "set revision for 4pm tomorrow", "start work"]) expect(deed(said), said).toBeNull();
  });

  it("knows pause, carry on, stop, time left, sleep and undo, and leaves the rest alone", () => {
    const asks = (said: string) => deed(said)?.ask ?? null;
    expect(["pause", "pause the timer", "resume", "carry on with the session", "stop the timer", "end my focus session", "how long is left", "how's the timer going"].map(asks))
      .toEqual(["timer.pause", "timer.pause", "timer.resume", "timer.resume", "timer.stop", "timer.stop", "timer.left", "timer.left"]);
    expect(["I'm going to sleep", "heading to bed now", "I'm awake", "I just woke up", "undo that"].map(asks)).toEqual(["sleep", "sleep", "wake", "wake", "undo"]);
    for (const said of ["stop", "good night", "good morning", "how did I sleep", "how much maths did I do this week", "put revision at 4pm tomorrow", "log 3 sets of 15 push-ups", "morning stretch done", "revised integration by parts",
      "what have I got today", "what's on today", "save this quote: add water to my list", "how long until my next exam", "I'm up for football on Friday", "add football on Sunday at 10", "start"]) {
      expect(["todo.tick", null], said).toContain(asks(said));
    }
  });
});
