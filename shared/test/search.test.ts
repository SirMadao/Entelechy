import { describe, expect, it } from "vitest";
import { resolveLine, showLabel, searchTopics } from "../src/academy/search";
import { AQA_MATHS_7357 as spec } from "../src/academy/spec-aqa-7357";

describe("mapping a paper by typing", () => {
  it("finds topics by words, only those the component can examine", () => {
    expect(searchTopics(spec, "P1", "integration by parts")[0]?.code).toBe("H5");
    expect(searchTopics(spec, "P1", "vectors").some((r) => r.code.startsWith("J"))).toBe(false); // J (vectors) is Paper 2 only
    expect(searchTopics(spec, "P2", "vectors")[0]?.code).toBe("J1");
  });
  it("reads 'part marks topic' lines with words or codes", () => {
    expect(resolveLine(spec, "P1", "2 5 integration by parts", [])).toEqual({ ok: true, part: { label: "2", marks: 5, topics: ["H5"] } });
    expect(resolveLine(spec, "P1", "3b 4 h5+e6", [])).toEqual({ ok: true, part: { label: "3b", marks: 4, topics: ["H5", "E6"] } });
  });
  it("accepts labels written as on the paper", () => {
    expect(resolveLine(spec, "P1", "1(a) 2 indices", [])).toMatchObject({ ok: true, part: { label: "1a" } });
    expect(resolveLine(spec, "P1", "q1 2 indices", [])).toMatchObject({ ok: false, problem: /Start with the part/ });
    expect(showLabel("1a")).toBe("1(a)");
    expect(showLabel("3bii")).toBe("3(b)(ii)");
    expect(showLabel("12")).toBe("12");
  });
  it("lets later parts of a question inherit its topic", () => {
    const first = resolveLine(spec, "P1", "3a 2 surds", []);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(resolveLine(spec, "P1", "3b 4", [first.part])).toEqual({ ok: true, part: { label: "3b", marks: 4, topics: ["B2"] } });
  });
  it("explains what's wrong", () => {
    expect(resolveLine(spec, "P1", "3b four surds", [])).toMatchObject({ ok: false, problem: /Marks/ });
    expect(resolveLine(spec, "P1", "3b 4", [])).toMatchObject({ ok: false, problem: /first part of question 3/ });
    expect(resolveLine(spec, "P1", "3b 4 zzzz", [])).toMatchObject({ ok: false, problem: /No topic matches/ });
    expect(resolveLine(spec, "P1", "3b 4 a1+b1+c1", [])).toMatchObject({ ok: false, problem: /two topics/ });
  });
});
