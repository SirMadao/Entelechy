import { describe, expect, it } from "vitest";
import { foldPlan, itemState, parsePlanFile, planWeekProblem, standing, weekFor, type PlanItem, type PlanWeekBody, type StudyLog } from "../src/academy/plan";
import type { Tick } from "../src/academy/revision";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";

const M = "aqa-7357";
const topic = (id: string, ...topics: string[]): PlanItem => ({ id, subject: M, title: id, topics });
const week = (start: string, ...items: PlanItem[]): PlanWeekBody => ({ start, title: "Week", items });
let clock = Date.parse("2027-04-01T12:00:00Z");
const rec = <K extends RecordKind>(kind: K, body: RecordBodies[K]): EntRecord<K> => {
  const id = newId(++clock);
  return { id, kind, ref: id, deviceId: id, createdAt: clock, body };
};
const tick = (code: string, on: string): Tick => ({ id: `${code}${on}`, subject: M, topic: code, on });
const log = (l: Partial<StudyLog> = {}): StudyLog => ({ ticks: [], papers: [], attempts: [], ...l });
const w1 = week("2027-04-05", topic("a", "A1", "B1"), topic("b", "B2"));
const w2 = week("2027-04-12", topic("c", "B1"), topic("d", "B3"), { id: "p", subject: M, title: "Paper 1", paper: "P1" }, { id: "o", subject: null, title: "Recall" });
const plan = foldPlan([w2, w1].map((w) => rec("plan.week", w)));

describe("revision plan", () => {
  it("keeps the latest save of each week and drops a week saved empty", () => {
    const p = foldPlan([rec("plan.week", w1), rec("plan.week", w2), rec("plan.week", { ...w1, items: [] }), rec("plan.week", { ...w2, title: "New" })]);
    expect(p.weeks.map((w) => w.title)).toEqual(["New"]);
  });
  it("shows this week, the first before it starts and the last after it ends", () => {
    expect(["2027-04-01", "2027-04-11", "2027-04-12", "2027-06-01"].map((d) => weekFor(plan, d))).toEqual([0, 0, 1, 1]);
  });
  it("counts ticks from the item's own week on, and only today's can be taken back", () => {
    const state = (today: string, ...ticks: Tick[]) => itemState(w1.items[0]!, w1, plan, log({ ticks }), today);
    expect(state("2027-04-06", tick("A1", "2027-04-04"))).toMatchObject({ done: false, left: ["A1", "B1"] });
    expect(state("2027-04-06", tick("A1", "2027-04-05"))).toMatchObject({ done: false, left: ["B1"], today: [] });
    expect(state("2027-04-14", tick("A1", "2027-04-05"), tick("B1", "2027-04-14"))).toMatchObject({ done: true, left: [], today: ["B1"] });
  });
  it("counts a paper once a sitting is logged that week, and keeps other ticks", () => {
    const papers = [{ id: "x", subject: M, component: "P1", series: "June 2019", parts: [], deleted: false }] as unknown as StudyLog["papers"];
    const sat = (satOn: string) => itemState(w2.items[2]!, w2, plan, log({ papers, attempts: [{ paperId: "x", satOn, deleted: false }] as unknown as StudyLog["attempts"] }), "2027-04-18");
    expect(sat("2027-04-16")).toMatchObject({ done: true, logged: true });
    expect(sat("2027-04-10").done).toBe(false);
    const done = (...d: boolean[]) => itemState(w2.items[3]!, w2, foldPlan([rec("plan.week", w2), ...d.map((x) => rec("plan.done", { item: "o", done: x }))]), log(), "2027-04-13").done;
    expect([done(), done(true), done(true, false)]).toEqual([false, true, false]);
  });
  it("judges only the weeks already over, each topic once", () => {
    expect(standing(plan, [], "2027-04-11")).toMatchObject({ due: 0, onTrack: true });
    expect(standing(plan, [tick("A1", "2027-04-06"), tick("B1", "2027-04-12")], "2027-04-12")).toEqual({
      due: 3, done: 2, onTrack: false,
      catchUp: [{ subject: M, topic: "B1", week: "2027-04-05", doneToday: true }, { subject: M, topic: "B2", week: "2027-04-05", doneToday: false }],
    });
    expect(standing(plan, ["A1", "B1", "B2"].map((t) => tick(t, "2027-04-07")), "2027-04-12")).toMatchObject({ done: 3, onTrack: true, catchUp: [] });
  });
  it("refuses a bad file in plain words, and checks records the same way", () => {
    const file = (weeks: unknown) => JSON.stringify({ format: "entelechy-revision-plan", version: 1, weeks });
    expect(parsePlanFile(file([w2, w1])).map((w) => w.start)).toEqual([w1.start, w2.start]);
    expect(() => parsePlanFile("{}", "week.json")).toThrow("week.json is not a revision plan file");
    expect(() => parsePlanFile(file([week("2027-04-05", topic("a", "Z9"))]))).toThrow("the week of 2027-04-05: unknown topic Z9");
    expect(() => parsePlanFile(file([w1, week("2027-04-12", topic("a", "B2"))]))).toThrow("share the ID a");
    expect(planWeekProblem({ ...w1, start: "2027-04-06" })).toBe("start must be a Monday");
    expect(planWeekProblem({ ...w1, items: [{ id: "x", subject: M, title: "x", paper: "P9" }] })).toBe("unknown paper");
    expect(validateRecord(rec("plan.week", w2)).ok).toBe(true);
    expect(validateRecord(rec("plan.done", { item: "Bad ID", done: true })).ok).toBe(false);
  });
});
