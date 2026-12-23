import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isEcho, isStop, listen, settleMs } from "../src/nexus/speech";

class Fake {
  static last: Fake;
  continuous = false;
  stopped = 0;
  onresult: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() { Fake.last = this; }
  start() {}
  stop() { this.stopped++; }
  abort() {}
  hear(text: string, isFinal = false) { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] }); }
}

describe("listening for a reply (D-093)", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("SpeechRecognition", Fake); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("holds one session open for a reply, and takes words the browser never marks as final", async () => {
    const l = listen({ keepOpen: 20_000 });
    expect(Fake.last.continuous).toBe(true);
    Fake.last.hear("what's");
    vi.advanceTimersByTime(1000);
    Fake.last.hear("what's next");
    vi.advanceTimersByTime(1499);
    expect(Fake.last.stopped).toBe(0);
    vi.advanceTimersByTime(1);
    expect(await l.result).toBe("what's next");
  });

  it("gives up quietly when nothing is said, but not while Dan is mid-sentence", async () => {
    const quiet = listen({ keepOpen: 20_000 });
    vi.advanceTimersByTime(20_000);
    expect(await quiet.result).toBe("");
    const late = listen({ keepOpen: 20_000 });
    vi.advanceTimersByTime(19_900);
    Fake.last.hear("add");
    vi.advanceTimersByTime(1000);
    Fake.last.hear("add milk to my list", true);
    expect(await late.result).toBe("add milk to my list");
  });

  it("answers a plain yes sooner, but waits after no", () => {
    expect(settleMs("Yes, sir.")).toBeLessThan(settleMs("no"));
    expect(settleMs("undo that")).toBeLessThan(settleMs("undo that and add milk"));
  });

  it("knows its own voice, and a stop said on its own", () => {
    expect(isEcho("tomorrow, sir: maths", "Two things tomorrow, sir: Maths at 1:40.")).toBe(true);
    expect(isEcho("two things tomorrow sir mats at 1:40", "Two things tomorrow, sir: Maths at 1:40.")).toBe(true);
    expect(isEcho("maths", "Maths at 1:40, sir.")).toBe(false);
    expect(isEcho("what about friday", "Two things tomorrow, sir.")).toBe(false);
    for (const s of ["Stop.", "nexus stop", "Hold on", "that's enough"]) expect(isStop(s)).toBe(true);
    for (const s of ["stop the timer", "full stop at four", "wait until five"]) expect(isStop(s)).toBe(false);
  });
});
