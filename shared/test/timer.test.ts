import { describe, expect, it } from "vitest";
import {
  checkEvents, creditedSpans, finishAtLastSeen, focusByDay, focusMs, needsLongCheck,
  needsSettling, overlapMs, plannedEnd, sessionState, SETTLE_GAP_MS, type TimerEvent,
} from "../src/timer";

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 10, 9, 0); // 09:00 London (GMT), 10 January 2027
const at = (m: number) => T0 + m * MIN;
const ev = (...pairs: [TimerEvent["type"], number][]): TimerEvent[] => pairs.map(([type, m]) => ({ type, at: at(m) }));

describe("checkEvents", () => {
  it("accepts start, pause/resume pairs and a finish", () => {
    expect(checkEvents(ev(["start", 0], ["pause", 10], ["resume", 15], ["finish", 40]))).toEqual({ ok: true });
  });
  it.each([
    ["empty", []],
    ["no start", ev(["pause", 0])],
    ["two pauses", ev(["start", 0], ["pause", 5], ["pause", 6])],
    ["resume while running", ev(["start", 0], ["resume", 5])],
    ["event after finish", ev(["start", 0], ["finish", 5], ["resume", 6])],
    ["time goes backwards", ev(["start", 10], ["finish", 5])],
  ])("rejects %s", (_name, events) => {
    expect(checkEvents(events).ok).toBe(false);
  });
});

describe("focus time", () => {
  it("counts the whole time a phone was locked, because it uses timestamps", () => {
    expect(focusMs(ev(["start", 0], ["finish", 120]))).toBe(120 * MIN);
  });
  it("counts only unpaused time (D-031)", () => {
    expect(focusMs(ev(["start", 0], ["pause", 25], ["resume", 30], ["finish", 60]))).toBe(55 * MIN);
  });
  it("counts a running session up to now", () => {
    const events = ev(["start", 0], ["pause", 10], ["resume", 20]);
    expect(sessionState(events)).toBe("running");
    expect(focusMs(events, at(50))).toBe(40 * MIN);
  });
  it("needs a time to count a running session up to", () => {
    expect(() => focusMs(ev(["start", 0]))).toThrow();
  });
  it("applies a trim", () => {
    expect(focusMs(ev(["start", 0], ["pause", 30], ["resume", 40], ["finish", 100]), undefined, at(50))).toBe(40 * MIN);
  });
});

describe("settling an unfinished session", () => {
  const open = ev(["start", 0], ["pause", 30]);
  it("asks only after more than 10 minutes unseen", () => {
    expect(needsSettling(open, at(30), at(30) + SETTLE_GAP_MS)).toBe(false);
    expect(needsSettling(open, at(30), at(30) + SETTLE_GAP_MS + 1)).toBe(true);
  });
  it("never asks about a finished session", () => {
    expect(needsSettling(ev(["start", 0], ["finish", 5]), at(5), at(500))).toBe(false);
  });
  it("finishes at the last time seen", () => {
    const running = ev(["start", 0]);
    const fin = finishAtLastSeen(running, at(45));
    expect(focusMs([...running, fin])).toBe(45 * MIN);
  });
  it("never finishes before the last event", () => {
    expect(finishAtLastSeen(open, at(10)).at).toBe(at(30));
  });
});

describe("three-hour check (D-023)", () => {
  it("flags only sessions over three hours of focus", () => {
    expect(needsLongCheck(ev(["start", 0], ["finish", 180]))).toBe(false);
    expect(needsLongCheck(ev(["start", 0], ["finish", 181]))).toBe(true);
    expect(needsLongCheck(ev(["start", 0], ["pause", 100], ["resume", 200], ["finish", 290]))).toBe(true);
  });
});

describe("overlapping sessions from two devices", () => {
  const pc = { id: "a", events: ev(["start", 0], ["finish", 60]) };
  const phone = { id: "b", events: ev(["start", 30], ["finish", 90]) };

  it("reports the overlap", () => {
    expect(overlapMs(pc, phone)).toBe(30 * MIN);
  });
  it("counts overlapping time once, for the earlier session", () => {
    const c = creditedSpans([pc, phone]);
    expect(c.get("a")).toEqual([{ from: at(0), to: at(60) }]);
    expect(c.get("b")).toEqual([{ from: at(60), to: at(90) }]);
  });
  it("gives the same result whatever order the sessions arrive in", () => {
    expect(creditedSpans([phone, pc])).toEqual(creditedSpans([pc, phone]));
    expect(focusByDay([phone, pc])).toEqual(focusByDay([pc, phone]));
  });
  it("breaks equal starts by ID", () => {
    const x = { id: "x", events: ev(["start", 0], ["finish", 10]) };
    const y = { id: "y", events: ev(["start", 0], ["finish", 20]) };
    const c = creditedSpans([y, x]);
    expect(c.get("x")).toEqual([{ from: at(0), to: at(10) }]);
    expect(c.get("y")).toEqual([{ from: at(10), to: at(20) }]);
  });
  it("handles a session entirely inside another, around its pause", () => {
    const outer = { id: "o", events: ev(["start", 0], ["pause", 20], ["resume", 40], ["finish", 60]) };
    const inner = { id: "i", events: ev(["start", 10], ["finish", 50]) };
    const c = creditedSpans([outer, inner]);
    expect(c.get("i")).toEqual([{ from: at(20), to: at(40) }]);
    expect(focusByDay([outer, inner]).get("2027-01-10")).toBe(60 * MIN);
  });
  it("refuses unfinished sessions", () => {
    expect(() => creditedSpans([{ id: "r", events: ev(["start", 0]) }])).toThrow();
  });
});

describe("days", () => {
  it("counts a session that crosses midnight on the day it started (review 004)", () => {
    const late = { id: "l", events: [
      { type: "start" as const, at: Date.UTC(2027, 0, 10, 23, 30) },
      { type: "finish" as const, at: Date.UTC(2027, 0, 11, 0, 30) },
    ] };
    expect([...focusByDay([late])]).toEqual([["2027-01-10", 60 * MIN]]);
  });
  it("uses London time in summer (BST)", () => {
    // 23:30 UTC on 1 June is 00:30 BST on 2 June.
    const s = { id: "s", events: [
      { type: "start" as const, at: Date.UTC(2027, 5, 1, 23, 30) },
      { type: "finish" as const, at: Date.UTC(2027, 5, 2, 0, 0) },
    ] };
    expect([...focusByDay([s])]).toEqual([["2027-06-02", 30 * MIN]]);
  });
  it("measures real elapsed time across the clocks going forward", () => {
    // Clocks go forward at 01:00 UTC on 28 March 2027: 00:30 GMT to 02:30 BST is one hour.
    const s = { id: "c", events: [
      { type: "start" as const, at: Date.UTC(2027, 2, 28, 0, 30) },
      { type: "finish" as const, at: Date.UTC(2027, 2, 28, 1, 30) },
    ] };
    expect([...focusByDay([s])]).toEqual([["2027-03-28", 60 * MIN]]);
  });
});

import { validateRecord } from "../src/records";
import { newId } from "../src/ids";

describe("planned length on a start event (D-049)", () => {
  const base = (body: Record<string, unknown>) => ({ id: newId(T0), kind: "timer.event", ref: newId(T0), deviceId: newId(T0), createdAt: T0, body });
  it("is allowed on a start, as whole minutes from 1 to 600", () => {
    expect(validateRecord(base({ type: "start", at: T0, plannedMin: 50 })).ok).toBe(true);
    expect(validateRecord(base({ type: "start", at: T0, plannedMin: 0 })).ok).toBe(false);
    expect(validateRecord(base({ type: "start", at: T0, plannedMin: 2.5 })).ok).toBe(false);
  });
  it("is refused on other events", () => {
    expect(validateRecord(base({ type: "pause", at: T0, plannedMin: 50 })).ok).toBe(false);
  });
});

describe("typed timer lengths (Dan, 17 December)", () => {
  it("reads minutes, hours and h:mm", async () => {
    const { parsePlannedLength } = await import("../src/timer");
    expect(parsePlannedLength("45")).toBe(45);
    expect(parsePlannedLength("45m")).toBe(45);
    expect(parsePlannedLength("90 min")).toBe(90);
    expect(parsePlannedLength("1h")).toBe(60);
    expect(parsePlannedLength("1h30")).toBe(90);
    expect(parsePlannedLength("1h 30m")).toBe(90);
    expect(parsePlannedLength("2:15")).toBe(135);
    expect(parsePlannedLength(" 25 ")).toBe(25);
  });
  it("refuses what isn't a length, or is outside 1 minute to 10 hours", async () => {
    const { parsePlannedLength } = await import("../src/timer");
    for (const bad of ["", "0", "601", "11h", "abc", "1:75", "-5", "1.5h"]) expect(parsePlannedLength(bad)).toBeNull();
  });
});

describe("plannedEnd", () => {
  const MIN = 60_000;
  it("leaves pauses out and is null when paused, finished or already past", () => {
    expect(plannedEnd([{ type: "start", at: 0 }], 25)).toBe(25 * MIN);
    const paused = [{ type: "start" as const, at: 0 }, { type: "pause" as const, at: 10 * MIN }];
    expect(plannedEnd(paused, 25)).toBeNull();
    expect(plannedEnd([...paused, { type: "resume", at: 40 * MIN }], 25)).toBe(55 * MIN);
    expect(plannedEnd([...paused, { type: "resume", at: 40 * MIN }], 10)).toBeNull();
    expect(plannedEnd([{ type: "start", at: 0 }, { type: "finish", at: MIN }], 25)).toBeNull();
  });
});
