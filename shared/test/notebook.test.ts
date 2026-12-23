import { describe, expect, test } from "vitest";
import { blocks, inline, linkBeing, linkedFrom, linksIn, pageFromFile, renameLinks, searchPages, ticksIn, toggleTick, type Page } from "../src/notebook";

const page = (id: string, title: string, text = ""): Page => ({ skill: "chess", id, title, text, section: null, game: null, at: 0, savedAt: 0 });

describe("links between pages", () => {
  const italian = page("1", "Italian Game", "See [[Two Knights]] and [[two knights|this]]."), knights = page("2", "Two Knights", "From [[ITALIAN  game]].");
  test("a link finds its page whatever its capitals, and shows who links back", () => {
    expect(linksIn(italian.text)).toEqual(["Two Knights"]);
    expect(linkedFrom([italian, knights], italian)).toEqual([knights]);
    expect(linkedFrom([italian, page("3", "")], page("3", ""))).toEqual([]);
  });
  test("renaming a page moves the links to it and nothing else", () => {
    expect(renameLinks("[[Two Knights]] [[two knights|this]] [[Pins]] Two Knights", "Two Knights", "Ng5 lines")).toBe("[[Ng5 lines]] [[Ng5 lines|this]] [[Pins]] Two Knights");
    expect(renameLinks("[[A]]", "A", "$& costs")).toBe("[[$& costs]]");
  });
  test("the link being typed is known at the caret", () => {
    expect(linkBeing("see [[ita", 9)).toEqual({ from: 4, typed: "ita" });
    expect(linkBeing("see [[ita]] x", 12)).toBeNull();
  });
  test("search looks in titles first", () => expect(searchPages([knights, italian], "italian").map((p) => p.id)).toEqual(["1", "2"]));
});

describe("reading a page", () => {
  test("chess moves stay as typed, and ordinary numbered lines are a list", () => {
    expect(blocks("1. e4 e5\n2. Nf3 Nc6\n3. O-O").map((b) => b.kind)).toEqual(["para"]);
    expect(blocks("1. Look for checks\n2. Look for captures")).toMatchObject([{ kind: "list", ordered: true, items: [[{ text: "Look for checks" }], [{ text: "Look for captures" }]] }]);
  });
  test("every kind of block", () => {
    const text = "# Plan\nOne\ntwo\n\nthree\n> **Goal**\n> Win\n\n- a\n- b\n- [ ] c\n- [x] d\n---\n{progress}\n| A | B |\n|---|---|\n| [[X|y]] | 2 |\nend";
    expect(blocks(text).map((b) => b.kind)).toEqual(["heading", "para", "para", "quote", "list", "ticks", "rule", "progress", "table", "para"]);
    expect(blocks(text)[8]).toMatchObject({ rows: [[[{ kind: "page", to: "X", text: "y" }], [{ text: "2" }]]] });
  });
  test("words, links and addresses in a line", () => {
    expect(inline("**Pin** the *knight*, see [here](https://a.org/x_(y)) or https://b.org/z.").map((x) => [x.kind, x.text])).toEqual([
      ["bold", "Pin"], ["text", " the "], ["italic", "knight"], ["text", ", see "], ["url", "here"], ["text", " or "], ["url", "https://b.org/z"], ["text", "."]]);
    expect(inline("[x](javascript:alert(1))")).toEqual([{ kind: "text", text: "[x](javascript:alert(1))" }]);
  });
  test("a tick box is ticked on its own line and counted", () => {
    const text = "- [ ] one\ntext\n- [x] two";
    expect(ticksIn(text)).toEqual({ done: 1, of: 2 });
    expect(toggleTick(text, 0)).toBe("- [x] one\ntext\n- [x] two");
    expect(toggleTick(text, 2)).toBe("- [ ] one\ntext\n- [ ] two");
    expect(toggleTick(text, 1)).toBe(text);
    expect(toggleTick(text, 9)).toBe(text);
  });
});

test("a Markdown file becomes a page in the section it names", () => {
  expect(pageFromFile("Chess Roadmap.md", "---\nsection: Roadmap\n---\n# Hi\n")).toEqual({ title: "Chess Roadmap", section: "Roadmap", text: "# Hi" });
  expect(pageFromFile("a.md", "---\nnot front matter")).toEqual({ title: "a", section: "", text: "---\nnot front matter" });
});
