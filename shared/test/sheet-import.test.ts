import { describe, expect, it } from "vitest";
import { matchRow, parseCsv, parseSheetDate, planImport, readSheet, ticksToWrite } from "../src/academy/sheet-import";
import { subject } from "../src/academy/subjects";

const aqa = subject("aqa-7357")!;
const fm = subject("edexcel-9fm0")!;
const cs = subject("ocr-h446")!;

// Shaped like a subject tab downloaded as CSV (made-up dates).
const CSV = [
  "Edexcel A Level Further Maths (9FM0),,,,,,,",
  ",Topics,Reviewed,Never reviewed,Stale (21+ days),Total reviews,Coverage,Avg difficulty",
  ",49,26,23,15,44,53%,2.1",
  ",,,,,,,",
  "Ref,Topic,Last Reviewed,Days Since,Difficulty,# of Reviews,Progress,Notes",
  "Core Pure: Complex Numbers,,,,,,,",
  'CP2,"Argand diagrams and modulus-argument form",3/9/26,100,2,2,██,',
  "CP2,Loci and regions in the Argand diagram,5/9/26,98,2,2,██,",
  "CP2,nth roots and roots of unity,,,,0,░░,",
  'CP5,Volumes of revolution,14/12/26,2,3,3,███,"Rectangles, cylinders"',
  "FM2.4,\"Kinematics: acceleration as a function of t, x or v\",1/10/26,,,1,,",
].join("\r\n");

describe("Sheet import (D-018)", () => {
  it("parses quoted CSV cells", () => {
    expect(parseCsv('a,"b, c","d ""e"""\n1,2,3')).toEqual([["a", "b, c", 'd "e"'], ["1", "2", "3"]]);
  });

  it("reads Sheet dates as day/month/year", () => {
    expect(parseSheetDate("27/8/26")).toBe("2026-08-27");
    expect(parseSheetDate("09/01/2026")).toBe("2026-01-09");
    expect(parseSheetDate("31/2/26")).toBeNull();
    expect(parseSheetDate("")).toBeNull();
  });

  it("finds the subject, the header and the topic rows", () => {
    const read = readSheet(CSV);
    expect(read.subjectId).toBe("edexcel-9fm0");
    expect(read.rows.map((r) => r.title)).toEqual([
      "Argand diagrams and modulus-argument form",
      "Loci and regions in the Argand diagram",
      "nth roots and roots of unity",
      "Volumes of revolution",
      "Kinematics: acceleration as a function of t, x or v",
    ]);
    expect(read.rows[2]!.last).toBeNull();
    expect(readSheet("a,b\n1,2").problem).toMatch(/header/);
  });

  it("matches rows to spec topics by words, exact codes and known overrides", () => {
    expect(matchRow(cs, { ref: "1.4.2", title: "Stacks, queues and linked lists" })).toEqual(["1.4.2"]);
    expect(matchRow(aqa, { ref: "B", title: "Surds and rationalising denominators" })).toEqual(["B2"]);
    expect(matchRow(aqa, { ref: "H", title: "Integration by parts" })).toEqual(["H5"]);
    expect(matchRow(aqa, { ref: "G", title: "Derivatives of xⁿ, eᵏˣ, aᵏˣ, sin kx, cos kx, ln x" })).toEqual(["G2"]);
    expect(matchRow(fm, { ref: "CP2", title: "Argand diagrams and modulus-argument form" })).toEqual(["CP2.4", "CP2.5", "CP2.6"]);
    // The Sheet numbers FM2's kinematics 4; the spec says 5. Words win.
    expect(matchRow(fm, { ref: "FM2.4", title: "Kinematics: acceleration as a function of t, x or v" })).toEqual(["FM2-5.1"]);
    expect(matchRow(aqa, { ref: "Z", title: "Something else entirely" })).toEqual([]);
  });

  it("writes one tick per topic on its latest date, and nothing twice", () => {
    const items = planImport(fm, readSheet(CSV).rows);
    expect(items).toHaveLength(4); // the never-reviewed row is left out
    const ticks = ticksToWrite(items, {});
    expect(ticks).toEqual([
      { topic: "CP2.4", on: "2026-09-03" },
      { topic: "CP2.5", on: "2026-09-03" },
      { topic: "CP2.6", on: "2026-09-03" },
      { topic: "CP2.7", on: "2026-09-05" },
      { topic: "CP5.1", on: "2026-12-14" },
      { topic: "FM2-5.1", on: "2026-10-01" },
    ]);
    // Already ticked on that day or later: skipped. Older: written.
    const again = ticksToWrite(items, { "CP2.4": "2026-09-03", "CP2.7": "2026-12-01", "CP5.1": "2026-10-01" });
    expect(again.map((t) => t.topic)).toEqual(["CP2.5", "CP2.6", "CP5.1", "FM2-5.1"]);
  });

  it("keeps the latest date when two rows match one topic", () => {
    const rows = [
      { line: 1, ref: "A", title: "Proof by deduction, exhaustion and counter-example", last: "2026-04-13" },
      { line: 2, ref: "A", title: "Proof by contradiction", last: "2026-05-01" },
    ];
    expect(ticksToWrite(planImport(aqa, rows), {})).toEqual([{ topic: "A1", on: "2026-05-01" }]);
  });
});

describe("several tabs in one file", () => {
  it("splits at each tab's title row", async () => {
    const { readSheets } = await import("../src/academy/sheet-import");
    const two = [
      "AQA A Level Maths (7357),,",
      "Ref,Topic,Last Reviewed",
      "B,Surds and rationalising denominators,9/9/25",
      "OCR A Level Computer Science (H446),,",
      "Ref,Topic,Last Reviewed",
      "1.4.2,\"Stacks, queues and linked lists\",1/12/26",
    ].join("\n");
    const reads = readSheets(two);
    expect(reads.map((r) => [r.subjectId, r.rows.map((x) => x.title)])).toEqual([
      ["aqa-7357", ["Surds and rationalising denominators"]],
      ["ocr-h446", ["Stacks, queues and linked lists"]],
    ]);
    expect(readSheets(CSV)).toHaveLength(1);
  });
});

describe("rows from another subject", () => {
  it("are never matched by words", () => {
    expect(matchRow(aqa, { ref: "1.1.2", title: "GPUs, multicore and parallel systems" })).toEqual([]);
    expect(matchRow(aqa, { ref: "CP2", title: "Loci and regions in the Argand diagram" })).toEqual([]);
    expect(matchRow(cs, { ref: "B", title: "Surds and rationalising denominators" })).toEqual([]);
  });
});
