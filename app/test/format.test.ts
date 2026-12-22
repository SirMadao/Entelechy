import { describe, expect, it } from "vitest";
import { clock, duration, stoppedAt, timeOfDay } from "../src/ui/format";

describe("format", () => {
  it("formats clocks and durations", () => {
    expect(clock(3_909_000)).toBe("1:05:09");
    expect(duration(25 * 60_000)).toBe("25m");
    expect(duration(25 * 60_000 + 59_000)).toBe("25m");
    expect(duration(65 * 60_000)).toBe("1h 05m");
  });
  it("reads when a session stopped, in winter, in summer and past midnight", () => {
    const H = 3_600_000;
    const winter = Date.UTC(2027, 0, 10, 15, 0);
    expect(stoppedAt(winter, winter + 4 * H, "17:42")).toBe(Date.UTC(2027, 0, 10, 17, 42));
    const summer = Date.UTC(2027, 5, 10, 15, 0); // 16:00 BST
    expect(stoppedAt(summer, summer + 4 * H, "17:42")).toBe(Date.UTC(2027, 5, 10, 16, 42));
    expect(timeOfDay(Date.UTC(2027, 5, 10, 16, 42))).toBe("17:42");
    const late = Date.UTC(2027, 0, 10, 22, 0);
    expect(stoppedAt(late, late + 4 * H, "00:30")).toBe(Date.UTC(2027, 0, 11, 0, 30));
    // Outside the session, or not a time.
    expect(stoppedAt(late, late + 4 * H, "21:00")).toBeNull();
    expect(stoppedAt(late, late + 4 * H, "03:00")).toBeNull();
    expect(stoppedAt(late, late + 4 * H, "25:00")).toBeNull();
    expect(stoppedAt(late, late + 4 * H, "23")).toBeNull();
  });
});
