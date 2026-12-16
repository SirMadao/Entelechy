import { describe, expect, it } from "vitest";
import { atTimeOnDayOf, clock, duration, timeOfDay } from "../src/ui/format";

describe("format", () => {
  it("formats clocks and durations", () => {
    expect(clock(3_909_000)).toBe("1:05:09");
    expect(duration(25 * 60_000)).toBe("25m");
    expect(duration(25 * 60_000 + 59_000)).toBe("25m");
    expect(duration(65 * 60_000)).toBe("1h 05m");
  });
  it("reads a time on the same London day, in winter and summer", () => {
    const winter = Date.UTC(2027, 0, 10, 15, 0);
    expect(atTimeOnDayOf(winter, "17:42")).toBe(Date.UTC(2027, 0, 10, 17, 42));
    const summer = Date.UTC(2027, 5, 10, 15, 0); // 16:00 BST
    expect(atTimeOnDayOf(summer, "17:42")).toBe(Date.UTC(2027, 5, 10, 16, 42));
    expect(timeOfDay(Date.UTC(2027, 5, 10, 16, 42))).toBe("17:42");
    expect(atTimeOnDayOf(summer, "25:00")).toBeNull();
  });
});
