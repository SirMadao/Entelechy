import { describe, expect, it } from "vitest";
import { newId } from "../src/ids";
import { foldPractice, foldQuotes, PLACEHOLDER_QUOTE, PRACTICE_ACTIVITY, practiceToday, quoteOfDay } from "../src/practice";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";

const T = Date.UTC(2027, 3, 14, 9);
const DEV = newId(T);
const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], at: number): EntRecord<K> =>
  ({ id: newId(at), kind, ref, deviceId: DEV, createdAt: at, body });

describe("practice and quote records", () => {
  it("accepts well-formed items and quotes", () => {
    const ref = newId(T);
    for (const r of [
      rec("practice.create", ref, { domain: "chess", title: "Rook endgames", minutes: 30 }, T),
      rec("practice.edit", ref, { domain: "piano", title: "Hanon 1–5", minutes: 15 }, T),
      rec("practice.delete", ref, {}, T),
      rec("quote.create", ref, { text: "Become who you are.", author: "" }, T),
      rec("quote.delete", ref, {}, T),
    ]) expect(validateRecord(r)).toMatchObject({ ok: true });
  });
  it("rejects bad ones", () => {
    const ref = newId(T);
    const bad = [
      rec("practice.create", ref, { domain: "go" as "chess", title: "x", minutes: 30 }, T),
      rec("practice.create", ref, { domain: "chess", title: "", minutes: 30 }, T),
      rec("practice.create", ref, { domain: "chess", title: " padded ", minutes: 30 }, T),
      rec("practice.create", ref, { domain: "chess", title: "x", minutes: 2 }, T),
      rec("quote.create", ref, { text: "", author: "" }, T),
      rec("quote.create", ref, { text: "x".repeat(401), author: "" }, T),
      { ...rec("quote.create", ref, { text: "x", author: "" }, T), body: { text: "x", author: "", extra: 1 } },
    ];
    for (const r of bad) expect(validateRecord(r).ok).toBe(false);
  });
});

describe("folding", () => {
  it("keeps the latest edit, hides deleted items, and keeps the original order", () => {
    const a = newId(T), b = newId(T + 1);
    const items = foldPractice([
      rec("practice.create", a, { domain: "chess", title: "Tactics", minutes: 20 }, T),
      rec("practice.create", b, { domain: "piano", title: "Scales", minutes: 15 }, T + 1),
      rec("practice.edit", a, { domain: "chess", title: "Tactics puzzles", minutes: 25 }, T + 5),
    ]);
    expect(items.map((i) => [i.title, i.minutes, i.createdAt])).toEqual([["Tactics puzzles", 25, T], ["Scales", 15, T + 1]]);
    expect(foldPractice([rec("practice.create", a, { domain: "chess", title: "x", minutes: 20 }, T), rec("practice.delete", a, {}, T + 1)])).toEqual([]);
  });
  it("lists quotes oldest first without deleted ones", () => {
    const a = newId(T), b = newId(T + 1);
    const q = foldQuotes([
      rec("quote.create", b, { text: "Second", author: "Dan" }, T + 1),
      rec("quote.create", a, { text: "First", author: "" }, T),
      rec("quote.delete", b, {}, T + 2),
    ]);
    expect(q.map((x) => x.text)).toEqual(["First"]);
  });
});

describe("what Cockpit shows each day", () => {
  const quotes = ["A", "B", "C"].map((text, i) => ({ id: `q${i}`, createdAt: T + i, text, author: "" }));
  it("steps through quotes one a day, the same on every device", () => {
    expect(quoteOfDay([], "2027-04-14")).toBe(PLACEHOLDER_QUOTE);
    const days = ["2027-04-14", "2027-04-15", "2027-04-16", "2027-04-17"].map((d) => quoteOfDay(quotes, d).text);
    expect(new Set(days.slice(0, 3)).size).toBe(3);
    expect(days[3]).toBe(days[0]);
  });

  it("suggests one item per domain, least recently practised first", () => {
    const items = [
      { id: "c1", createdAt: 1, domain: "chess" as const, title: "Tactics", minutes: 20 },
      { id: "c2", createdAt: 2, domain: "chess" as const, title: "Endgames", minutes: 30 },
      { id: "p1", createdAt: 3, domain: "piano" as const, title: "Scales", minutes: 15 },
    ];
    const chessYesterday = { activityId: PRACTICE_ACTIVITY.chess, events: [{ at: T - 86_400_000 }] };
    const pianoLastWeek = { activityId: PRACTICE_ACTIVITY.piano, events: [{ at: T - 7 * 86_400_000 }] };
    const out = practiceToday(items, [chessYesterday, pianoLastWeek], "2027-04-14");
    expect(out.map((s) => [s.domain, s.lastPractised])).toEqual([["piano", "2027-04-07"], ["chess", "2027-04-13"]]);
    expect(practiceToday(items, [chessYesterday], "2027-04-14")[0]!.domain).toBe("piano"); // never practised comes first
    const a = practiceToday(items, [], "2027-04-14").find((s) => s.domain === "chess")!.item.id;
    const b = practiceToday(items, [], "2027-04-15").find((s) => s.domain === "chess")!.item.id;
    expect(a).not.toBe(b); // items take turns
    expect(practiceToday([], [], "2027-04-14")).toEqual([]);
  });
});
