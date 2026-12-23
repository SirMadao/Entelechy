import { expect, it } from "vitest";
import { loudness, pauseFor } from "../src/nexus/paidVoice";

it("stays on the free voice until credits return, checking again every few hours", () => {
  const hour = 3_600_000;
  expect(pauseFor(402, 2 * hour, 0)).toBe(2 * hour);
  expect(pauseFor(402, 500 * hour, 0)).toBe(6 * hour);
  expect(pauseFor(402, null, 0)).toBe(hour);
  expect(pauseFor(502, null, 0)).toBe(60_000);
  expect(pauseFor(503, null, 0)).toBe(600_000);
});

it("follows how loud the voice is", () => {
  const samples = new Float32Array(1000).map((_, i) => (i < 400 ? 0 : i < 800 ? 0.5 : 0.25));
  const levels = loudness(samples, 10_000);
  expect(levels[0]).toBe(0);
  expect(levels[1]).toBe(1);
  expect(levels[2]).toBeCloseTo(0.5);
});
