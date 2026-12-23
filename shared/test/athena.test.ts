import { describe, expect, it } from "vitest";
import {
  chapterGrid, chapterRows, creditOf, foldAthena, folderOf, MAP_STARS, progressOf, randomQuote, READING_ACTIVITY, readingRows, searchAthena, SECTIONS, starMap, tidyUrl, titleFromUrl, trail,
  type EntryBody, type SourceBody,
} from "../src/athena";
import { ACTIVITIES } from "../src/chronos";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";

const T = Date.UTC(2027, 3, 14, 9);
const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], at = T): EntRecord<K> =>
  ({ id: newId(at), kind, ref, deviceId: newId(T), createdAt: at, body });
const book = (more: Partial<SourceBody> = {}): SourceBody => ({ type: "book", title: "The Salt Archive", author: "Nora Vale", url: "", chapters: 24, folder: null, ...more });
const entry = (more: Partial<EntryBody> = {}): EntryBody =>
  ({ type: "note", title: "", text: "Words", source: null, chapter: null, credit: "", folder: null, section: null, favourite: false, ...more });
const [B, N, F] = [newId(T), newId(T), newId(T)];

describe("Athena records", () => {
  const ok = (r: unknown) => validateRecord(r).ok;
  it("lets a thought be saved with nothing but its words", () => {
    expect(ok(rec("entry.set", N, entry()))).toBe(true);
    expect(ok(rec("entry.set", N, entry({ type: "character", title: "Mira", text: "" })))).toBe(true);
    expect(ok(rec("entry.set", N, entry({ text: "still typing \n" })))).toBe(true);
    expect(ok(rec("source.set", B, book({ author: "", chapters: null })))).toBe(true);
    expect(ok(rec("source.place", B, { chapter: 12, done: false }))).toBe(true);
    expect(ok(rec("reading.set", N, { source: B, chapter: null }))).toBe(true);
    expect(ok(rec("section.set", N, { name: "Courage", emoji: "" }))).toBe(true);
  });
  it("refuses empty entries, unsafe links and fields it does not know", () => {
    expect(ok(rec("entry.set", N, entry({ text: "  " })))).toBe(false);
    expect(ok(rec("entry.set", N, entry({ type: "quote", title: "Only a title", text: "" })))).toBe(false);
    expect(ok(rec("entry.set", N, entry({ chapter: 0 })))).toBe(false);
    expect(ok(rec("entry.set", N, { ...entry(), mood: "x" } as EntryBody))).toBe(false);
    expect(ok(rec("source.set", B, book({ url: "javascript:alert(1)" })))).toBe(false);
    expect(ok(rec("source.set", B, book({ title: "" })))).toBe(false);
    expect(ok(rec("folder.set", F, { name: " " }))).toBe(false);
  });
  it("has a Reading activity in Chronos and Sanctuary", () => {
    expect(ACTIVITIES.find((a) => a.id === READING_ACTIVITY)?.name).toBe("Reading");
  });
});

describe("links", () => {
  it("accepts web addresses only, and names a bare link from its address", () => {
    expect(tidyUrl("elipark.substack.com/p/the-waiting-mind")).toBe("https://elipark.substack.com/p/the-waiting-mind");
    for (const bad of ["The Waiting Mind", "javascript:alert(1)", "data:text/html,x", "Hello.", ""]) expect(tidyUrl(bad), bad).toBeNull();
    expect(titleFromUrl("https://elipark.substack.com/p/the-waiting-mind?utm=1")).toBe("The waiting mind");
    expect(titleFromUrl("https://www.example.com/")).toBe("example.com");
  });
});

describe("folding", () => {
  it("keeps a place, details and writing from different devices without one undoing another", () => {
    const d = foldAthena([
      rec("source.set", B, book(), T), rec("source.place", B, { chapter: 12, done: false }, T + 5), rec("source.set", B, book({ title: "Salt" }), T + 6),
      rec("entry.set", N, entry({ source: B, chapter: 9 }), T + 1), rec("entry.set", N, entry({ source: B, chapter: 9, text: "Edited" }), T + 9),
    ]);
    expect(d.sources[0]).toMatchObject({ title: "Salt", chapter: 12, touchedAt: T + 9 });
    expect(d.entries).toHaveLength(1);
    expect(d.entries[0]).toMatchObject({ text: "Edited", chapter: 9, createdAt: T + 1, updatedAt: T + 9 });
    expect(progressOf(d.sources[0]!)).toBe(0.5);
  });
  it("keeps the writing when a book is deleted, and unfiles what a deleted folder held", () => {
    const d = foldAthena([
      rec("source.set", B, book({ folder: F })), rec("folder.set", F, { name: "Fiction" }), rec("folder.delete", F, {}, T + 1),
      rec("entry.set", N, entry({ source: B, chapter: 3 })), rec("source.delete", B, {}, T + 2),
    ]);
    expect(d.sources[0]).toMatchObject({ deleted: true, folder: null });
    expect(creditOf(d.entries[0]!, d.sources)).toBe("Nora Vale · The Salt Archive · Ch. 3");
    expect(searchAthena(d, "salt").sources).toEqual([]);
  });
  it("moves a book's writing with it, unless the note has a folder of its own", () => {
    const G = newId(T), M = newId(T);
    const d = foldAthena([
      rec("folder.set", F, { name: "Fiction" }), rec("folder.set", G, { name: "Ideas" }), rec("source.set", B, book({ folder: F })),
      rec("entry.set", N, entry({ source: B })), rec("entry.set", M, entry({ source: B, folder: G })),
    ]);
    expect(folderOf(d.entries.find((e) => e.id === N)!, d.sources)).toBe(F);
    expect(folderOf(d.entries.find((e) => e.id === M)!, d.sources)).toBe(G);
  });
  it("starts with Dan's Euly sections, which can be renamed and deleted, and reads quotes saved the old way", () => {
    const calm = SECTIONS.find((s) => s.name === "Calm")!, life = SECTIONS.find((s) => s.name === "Life")!;
    const d = foldAthena([
      rec("section.set", calm.id, { name: "Stillness", emoji: "🌊" }), rec("section.delete", life.id, {}),
      rec("entry.set", N, entry({ type: "quote", section: life.id })), rec("quote.create", B, { text: "Old", author: "Dan" }),
    ]);
    expect(d.sections.map((s) => s.name)).toContain("Stillness");
    expect(d.sections).toHaveLength(SECTIONS.length - 1);
    expect(d.entries.find((e) => e.id === N)!.section).toBeNull();
    expect(d.entries.find((e) => e.id === B)).toMatchObject({ type: "quote", text: "Old", credit: "Dan" });
  });
});

describe("what the screens show", () => {
  const d = foldAthena([
    rec("source.set", B, book()), rec("source.place", B, { chapter: 4, done: false }),
    rec("entry.set", N, entry({ source: B, chapter: 2, title: "Low tide", text: "The harbour empties. Café" })),
    rec("entry.set", F, entry({ type: "quote", source: B, chapter: 3, text: "The tide returned" })),
  ]);
  const source = d.sources[0]!;
  it("lists chapters newest first, with the one Dan is on even before he writes about it", () => {
    expect(chapterRows(source, d.entries).map((r) => [r.chapter, r.note?.title ?? null, r.reading])).toEqual([[4, null, true], [2, "Low tide", false]]);
    expect(trail(source, d.entries)).toEqual([false, true, true, false]);
  });
  it("searches words in any order, ignoring accents and capitals", () => {
    expect(searchAthena(d, "cafe SALT").entries.map((e) => e.id)).toEqual([N]);
    expect(searchAthena(d, "chapter 2").entries.map((e) => e.id)).toEqual([N]);
    expect(searchAthena(d, "nothing here").entries).toEqual([]);
  });
  it("picks any quote at random, and only quotes", () => {
    expect(randomQuote([], 0.5)).toBeNull();
    for (const roll of [0, 0.5, 0.999, 1]) expect(randomQuote(d.entries, roll)?.id).toBe(F);
  });
  it("lists reading time once, from Athena or Sanctuary, and holds sessions over three hours", () => {
    const s = (id: string, from: number, min: number, activityId: string | null) => ({
      id, activityId, confirmed: false, events: [{ type: "start" as const, at: T + from * 60_000 }, { type: "finish" as const, at: T + (from + min) * 60_000 }],
    });
    const rows = readingRows([s("other", 0, 30, null), s("mine", 20, 30, READING_ACTIVITY), s("long", 100, 200, READING_ACTIVITY)], new Map([["mine", { source: B, chapter: 4 }]]));
    expect(rows.map((r) => [r.id, r.ms / 60_000, r.source, r.held])).toEqual([["long", 200, null, true], ["mine", 20, B, false]]);
  });
});

describe("the star map and chapter grid", () => {
  const id = (n: number) => `01900000-0000-7000-8000-${String(n).padStart(12, "0")}`;
  const many = (n: number) => foldAthena([
    ...Array.from({ length: n }, (_, i) => rec("source.set", id(i + 1), book())),
    ...Array.from({ length: 60 }, (_, i) => rec("entry.set", id(500 + i), entry({ source: i < 30 ? id(1) : null, text: "x" }))),
  ]);
  it("keeps every point on the map and each star where it was as books are added", () => {
    const small = many(5), big = many(MAP_STARS);
    const a = starMap(small.sources, small.entries), b = starMap(big.sources, big.entries);
    for (const p of [...b.stars, ...b.loose, ...b.stars.flatMap((s) => s.around)]) expect(Math.hypot(p.x - 200, p.y - 200)).toBeLessThan(200);
    for (const s of a.stars) expect(b.stars.find((o) => o.source.id === s.source.id)).toMatchObject({ x: s.x, y: s.y });
    expect(starMap(many(40).sources, []).stars).toHaveLength(MAP_STARS);
    // An empty map marks where the first books will go.
    expect(starMap([], []).places[0]).toEqual({ x: a.stars[0]!.x, y: a.stars[0]!.y });
    expect([a.places.length, b.places.length]).toEqual([1, 0]);
  });
  it("shows a whole book's chapters, or the stretch around where Dan is", () => {
    const at = (chapters: number | null, chapter: number | null) => {
      const d = foldAthena([rec("source.set", B, book({ chapters })), rec("source.place", B, { chapter, done: false }), rec("entry.set", N, entry({ source: B, chapter: 2, text: "x" }))]);
      return chapterGrid(d.sources[0]!, d.entries);
    };
    const all = at(10, 4);
    expect(all).toHaveLength(10);
    expect([all[1]!.note?.id, all[1]!.read, all[3]!.here, all[3]!.read]).toEqual([N, true, true, false]);
    const long = at(300, 290);
    expect([long.length, long[0]!.chapter, long.some((c) => c.here)]).toEqual([40, 261, true]);
    expect(at(null, null).map((c) => c.chapter)).toEqual([1, 2]);
  });
});
