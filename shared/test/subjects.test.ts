import { describe, expect, it } from "vitest";
import { searchTopics } from "../src/academy/search";
import { SUBJECTS, subject, topicOnComponent } from "../src/academy/subjects";

const fm = subject("edexcel-9fm0")!;
const cs = subject("ocr-h446")!;

describe("Further Maths and Computer Science", () => {
  it("has all three of Dan's subjects, with unique codes", () => {
    expect(SUBJECTS.map((s) => s.name)).toEqual(["AQA Maths", "Edexcel Further Maths", "OCR Computer Science"]);
    for (const s of SUBJECTS) {
      const codes = s.topics.map((t) => t[0]);
      expect(new Set(codes).size).toBe(codes.length);
      // Every topic can be examined by at least one paper.
      for (const c of codes) expect(Object.keys(s.components).some((p) => topicOnComponent(s, p, c)), `${s.id} ${c}`).toBe(true);
    }
    expect(fm.topics).toHaveLength(73);
    expect(cs.topics).toHaveLength(24);
  });

  it("offers only the topics each paper can examine", () => {
    expect(topicOnComponent(fm, "CP1", "CP2.4")).toBe(true);
    expect(topicOnComponent(fm, "CP1", "FM1-4.1")).toBe(false);
    expect(topicOnComponent(fm, "FM1", "FM1-4.1")).toBe(true);
    expect(topicOnComponent(fm, "FM2", "FM1-4.1")).toBe(false);
    expect(topicOnComponent(cs, "P1", "1.4.2")).toBe(true);
    expect(topicOnComponent(cs, "P2", "1.4.2")).toBe(false);
  });

  it("finds topics by words, including the extra search words", () => {
    expect(searchTopics(fm, "CP1", "de moivre")[0]?.code).toBe("CP2.8");
    expect(searchTopics(fm, "CP2", "integrating factor")[0]?.code).toBe("CP9.1");
    expect(searchTopics(fm, "FM1", "restitution")[0]?.code).toBe("FM1-4.1");
    expect(searchTopics(fm, "FM2", "vertical circle")[0]?.code).toBe("FM2-1.2");
    expect(searchTopics(cs, "P2", "binary search")[0]?.code).toBe("2.3.1");
    expect(searchTopics(cs, "P1", "karnaugh")[0]?.code).toBe("1.4.3");
    expect(searchTopics(cs, "P1", "stacks")[0]?.code).toBe("1.4.2");
    expect(searchTopics(cs, "P1", "1.3.2")[0]?.code).toBe("1.3.2");
  });
});
