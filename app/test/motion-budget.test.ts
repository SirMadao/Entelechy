import { expect, test } from "vitest";
import { slowTransition } from "../src/ui/motionBudget";

test("a steady entrance or a brief hitch keeps the full effects", () => {
  expect(slowTransition(Array(44).fill(16))).toBe(false);
  expect(slowTransition([70, ...Array(40).fill(16)])).toBe(false);
});

test("detects sustained slow frames and stalls hidden by the median", () => {
  expect(slowTransition(Array(22).fill(33))).toBe(true);
  expect(slowTransition([220, ...Array(31).fill(16)])).toBe(true);
  expect(slowTransition([130, 130, ...Array(28).fill(16)])).toBe(true);
});

test("partial measurements cannot trigger lite mode", () => {
  expect(slowTransition([])).toBe(false);
  expect(slowTransition([310, 120])).toBe(false);
});
