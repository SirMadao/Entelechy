import { expect, test } from "vitest";
import { blocks, CHESS_SECTIONS, linksIn, nameKey, ticksIn, type Inline } from "../../shared/src/notebook";
import { ROADMAP } from "../src/ui/chessRoadmap";
import { START } from "../src/ui/chessRoadmapStart";

test("every page of the roadmap has a section of its own, and every link leads to a page", () => {
  const names = new Set(ROADMAP.map((p) => nameKey(p.title)));
  const sections = new Set(CHESS_SECTIONS.map((s) => nameKey(s.name)));
  expect(names.size).toBe(ROADMAP.length);
  expect(names.size).toBeGreaterThan(10);
  expect(names.has(nameKey(START))).toBe(true);
  for (const p of ROADMAP) {
    expect(sections.has(nameKey(p.section)), p.title).toBe(true);
    for (const l of linksIn(p.text)) expect(names.has(nameKey(l)), `${p.title}: ${l}`).toBe(true);
    if (p.text.includes("{progress}")) expect(ticksIn(p.text).of).toBeGreaterThan(0);
  }
});

test("nothing is left as raw marks, and addresses holding a board position stay whole", () => {
  const urls: string[] = [];
  const see = (list: Inline[], title: string) => { for (const x of list) { if (x.kind === "url") urls.push(x.to); else if (x.kind === "text") expect(x.text, title).not.toMatch(/\*\*|\[\[|\]\(|^\||^#/); } };
  for (const p of ROADMAP) for (const b of blocks(p.text)) {
    if (b.kind === "heading") see(b.inline, p.title);
    else if (b.kind === "para" || b.kind === "quote") b.lines.forEach((l) => see(l, p.title));
    else if (b.kind === "list") b.items.forEach((l) => see(l, p.title));
    else if (b.kind === "ticks") b.items.forEach((l) => see(l.inline, p.title));
    else if (b.kind === "table") [b.head, ...b.rows].forEach((r) => r.forEach((c) => see(c, p.title)));
  }
  const boards = urls.filter((u) => u.includes("/analysis/"));
  expect(boards.length).toBeGreaterThan(20);
  for (const u of boards) expect(u).toMatch(/standard\/([\dA-Za-z]+\/){7}[\dA-Za-z]+_[wb]_(-|[KQkq]+)_-_\d+_\d+$/);
});
