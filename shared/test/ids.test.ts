import { describe, expect, it } from "vitest";
import { isId, newId } from "../src/ids";

describe("newId", () => {
  it("makes valid, unique version 7 IDs", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId()));
    expect(ids.size).toBe(1000);
    for (const id of ids) {
      expect(isId(id)).toBe(true);
      expect(id[14]).toBe("7");
    }
  });
  it("sorts by creation time", () => {
    const a = newId(Date.UTC(2027, 0, 1));
    const b = newId(Date.UTC(2027, 0, 2));
    expect(a < b).toBe(true);
  });
});
