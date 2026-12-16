import { describe, expect, it } from "vitest";
import { acceptTopic, looksLikeLine, partsOf, rowFromLine, rowProblem, type MapRow } from "../src/academy/mapping";
import { AQA_MATHS_7357 as spec } from "../src/academy/spec-aqa-7357";

const row = (r: Partial<MapRow>): MapRow => ({ key: Math.random().toString(), q: "", part: "", marks: "", text: "", topics: [], ...r });

describe("the mapping grid", () => {
  it("fills a row from a whole typed line", () => {
    expect(looksLikeLine("2b 5 integration by parts")).toBe(true);
    expect(looksLikeLine("2 1")).toBe(false); // might become "2 12"
    expect(looksLikeLine("1(a) 3", true)).toBe(true);
    expect(looksLikeLine("integration")).toBe(false);
    expect(rowFromLine(spec, "P1", "2b 5 integration by parts", [])).toEqual({ q: "2", part: "b", marks: "5", text: "integration by parts", topics: [] });
    expect(rowFromLine(spec, "P1", "3 4 h5+e6", [])).toMatchObject({ q: "3", part: "", topics: ["H5", "E6"] });
  });

  it("lets a later part inherit its question's topic", () => {
    const first = row({ q: "3", part: "a", marks: "2", text: "Surds", topics: ["B2"] });
    expect(rowFromLine(spec, "P1", "3b 4", [first])).toMatchObject({ q: "3", part: "b", marks: "4", topics: ["B2"] });
  });

  it("accepts a suggestion, keeping an earlier topic", () => {
    expect(acceptTopic(spec, "P1", "integration by parts", "H5").topics).toEqual(["H5"]);
    expect(acceptTopic(spec, "P1", "surds + integ", "H5").topics).toEqual(["B2", "H5"]);
  });

  it("explains problems and saves only a fully mapped paper", () => {
    const a = row({ q: "1", part: "a", marks: "2", text: "Surds", topics: ["B2"] });
    const b = row({ q: "1", part: "a", marks: "3", text: "", topics: [] });
    expect(rowProblem(spec, "P1", b, [a, b])).toMatch(/listed twice/);
    expect(rowProblem(spec, "P1", row({ q: "2", marks: "50" }), [])).toMatch(/Marks/);
    expect(rowProblem(spec, "P1", row({ q: "2", marks: "4", topics: ["J1"] }), [])).toMatch(/isn't on this paper/);
    expect(partsOf(spec, "P1", [a, row({ q: "2", marks: "4", text: "vectors" })])).toBeNull(); // not mapped yet
    expect(partsOf(spec, "P1", [a, row({})])).toEqual([{ label: "1a", marks: 2, topics: ["B2"] }]); // blank rows ignored
  });
});
