import { describe, expect, test } from "vitest";
import { cellsOf, inline, linesOf, linkBeing, linkedFrom, linksIn, nextMark, pageFromFile, renameLinks, searchPages, ticksIn, type Page } from "../src/notebook";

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
  const kinds = (text: string) => linesOf(text.split("\n")).map((l) => l.kind);
  test("chess moves stay as typed, and ordinary numbered lines are a list", () => {
    expect(kinds("1. e4 e5\n2. Nf3 Nc6\n3. O-O")).toEqual(["text", "text", "text"]);
    expect(kinds("1. Look for checks\n2) Look for captures")).toEqual(["number", "number"]);
  });
  test("every kind of line", () => {
    expect(kinds("# Plan\nOne\n\n> **Goal**\n- a\n- [ ] c\n- [x] \n---\n{progress}\n| A | B |\n|---|---|\n| 1 | 2 |\nend\n| not | a table")).toEqual(
      ["heading", "text", "blank", "quote", "bullet", "tick", "tick", "rule", "progress", "table", "table", "table", "text", "text"]);
    expect(linesOf(["## Two", "  - [x] done"])).toEqual([{ kind: "heading", mark: 3, level: 2 }, { kind: "tick", mark: 8, done: true }]);
    expect(cellsOf("| [[X|y]] | 2 |")).toEqual(["[[X|y]]", "2"]);
  });
  test("words, links and addresses in a line, and what each covers", () => {
    const line = "**Pin** the *knight*, see [here](https://a.org/x_(y)) or https://b.org/z. [[A b|c]] [[D]]";
    expect(inline(line).filter((x) => x.kind !== "text").map((x) => [x.kind, x.text, line.slice(x.from, x.to)])).toEqual([
      ["bold", "Pin", "**Pin**"], ["italic", "knight", "*knight*"], ["url", "here", "[here](https://a.org/x_(y))"], ["url", "https://b.org/z", "https://b.org/z"], ["page", "c", "[[A b|c]]"], ["page", "D", "[[D]]"]]);
    for (const x of inline(line)) expect(line.slice(x.a, x.b)).toBe(x.text);
    expect(inline("[x](javascript:alert(1))")).toMatchObject([{ kind: "text", text: "[x](javascript:alert(1))" }]);
  });
  test("a picture is known by its ID and size", () => {
    const id = "0190aaaa-bbbb-7ccc-8ddd-eeeeffff0000";
    expect(inline(`See ![small](picture:${id})`)[1]).toMatchObject({ kind: "picture", id, size: "small" });
    expect(inline(`![](picture:${id})`)[0]).toMatchObject({ size: "large" });
    expect(inline("![x](https://example.com/a.png)").map((x) => x.kind)).toEqual(["text", "url"]);
  });
  test("tick boxes with words are counted", () => expect(ticksIn("- [ ] one\ntext\n- [x] two\n- [ ] ")).toEqual({ done: 1, of: 2 }));
  test("Enter carries a list on, and ends it on an empty item", () => {
    expect(["- a", "9. b", "- [x] c", "> d", "- ", "1. e4 e5", "plain"].map(nextMark)).toEqual(["- ", "10. ", "- [ ] ", "> ", "", null, null]);
  });
});

test("a Markdown file becomes a page in the section it names", () => {
  expect(pageFromFile("Chess Roadmap.md", "---\nsection: Roadmap\n---\n# Hi\n")).toEqual({ title: "Chess Roadmap", section: "Roadmap", text: "# Hi" });
  expect(pageFromFile("a.md", "---\nnot front matter")).toEqual({ title: "a", section: "", text: "---\nnot front matter" });
});
