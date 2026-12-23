import { describe, expect, test } from "vitest";
import { blocks, START_SECTIONS, linksIn, nameKey, ticksIn, type Inline } from "../../shared/src/notebook";
import { SKILLS } from "../../shared/src/skills";
import { ROADMAPS } from "../src/roadmaps";

describe.each(SKILLS.filter((s) => ROADMAPS[s]))("the %s roadmap", (skill) => {
test("every page has one of the notebook's sections, and every link leads to a page", async () => {
  const { PAGES: ROADMAP } = await ROADMAPS[skill]!.load();
  const names = new Set(ROADMAP.map((p) => nameKey(p.title)));
  const sections = new Set(START_SECTIONS[skill].map((s) => nameKey(s.name)));
  expect(names.size).toBe(ROADMAP.length);
  expect(names.size).toBeGreaterThan(10);
  expect(names.has(nameKey(ROADMAPS[skill]!.start))).toBe(true);
  for (const p of ROADMAP) {
    expect(sections.has(nameKey(p.section)), p.title).toBe(true);
    for (const l of linksIn(p.text)) expect(names.has(nameKey(l)), `${p.title}: ${l}`).toBe(true);
    if (p.text.includes("{progress}")) expect(ticksIn(p.text).of).toBeGreaterThan(0);
  }
});

test("nothing is left as raw marks, and addresses holding a board position stay whole", async () => {
  const { PAGES: ROADMAP } = await ROADMAPS[skill]!.load();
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
  expect(boards.length > 20).toBe(skill === "chess");
  for (const u of boards) expect(u).toMatch(/standard\/([\dA-Za-z]+\/){7}[\dA-Za-z]+_[wb]_(-|[KQkq]+)_-_\d+_\d+$/);
});
});
