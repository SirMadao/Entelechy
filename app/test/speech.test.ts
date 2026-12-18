import { describe, expect, it } from "vitest";
import { networkMessage, speechBrowser, speechLevel } from "../src/nexus/speech";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36";

describe("speechBrowser", () => {
  it("tells the Chrome-based browsers apart", () => {
    expect(speechBrowser(CHROME)).toBe("chrome");
    expect(speechBrowser(CHROME, true)).toBe("brave");
    expect(speechBrowser(CHROME + " Edg/147.0.0.0")).toBe("edge");
    expect(speechBrowser(CHROME + " OPR/120.0.0.0")).toBe("opera");
    expect(speechBrowser(CHROME + " Vivaldi/7.5")).toBe("vivaldi");
  });
  it("knows Safari and Firefox", () => {
    expect(speechBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe("safari");
    expect(speechBrowser("Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe("firefox");
  });
});

describe("networkMessage", () => {
  it("names a browser that blocks speech and points to Chrome or Edge", () => {
    expect(networkMessage("brave")).toMatch(/Brave blocks.*Chrome or Edge/);
    expect(networkMessage("opera")).toMatch(/^Opera/);
  });
  it("falls back to a connection hint elsewhere", () => {
    expect(networkMessage("chrome")).toMatch(/couldn't be reached/);
  });
});

describe("speechLevel", () => {
  it("is silent when Nexus isn't speaking", () => {
    expect(speechLevel(5000, { since: 0, lastWord: 0, words: 0 })).toBe(0);
  });
  it("peaks on a word and eases off", () => {
    const s = { since: 1000, lastWord: 2000, words: 3 };
    expect(speechLevel(2000, s)).toBe(1);
    expect(speechLevel(2200, s)).toBeLessThan(0.6);
    expect(speechLevel(4000, s)).toBeCloseTo(0.25, 2);
  });
  it("falls back to a pulse for voices without word events", () => {
    const s = { since: 1000, lastWord: 0, words: 0 };
    expect(speechLevel(1100, s)).toBe(0);
    const later = speechLevel(2000, s);
    expect(later).toBeGreaterThan(0);
    expect(later).toBeLessThanOrEqual(0.8);
  });
});
