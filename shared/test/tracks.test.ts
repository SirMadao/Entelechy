import { describe, expect, it } from "vitest";
import { londonInstant } from "../src/chronos";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { foldTracks, lightWeekChoices, trackNow, type TrackBody } from "../src/tracks";
import { parseWeekFile } from "../src/week-template";

const at = (day: string) => londonInstant(day, 18 * 60);
const step = (n: number) => ({ goal: `Goal ${n}`, practice: "Do it", test: "Done" });
const track: TrackBody = { name: "Pottery", order: 0, start: "2027-04-05", steps: [step(1), step(2), step(3)], light: step(0), lightWeek: "2027-04-19" };
const T = newId(at("2027-04-01"));
const rec = <K extends RecordKind>(kind: K, body: RecordBodies[K], day: string, ref = T): EntRecord<K> =>
  ({ id: newId(at(day)), kind, ref, deviceId: T, createdAt: at(day), body });
const now = (day: string, ...results: [number, boolean, string][]) => {
  const n = trackNow(foldTracks([rec("track.set", track, "2027-04-01"), ...results.map(([s, passed, d]) => rec("track.result", { step: s, passed }, d))])[0]!, day);
  return [n.state, n.index];
};

describe("skill plan", () => {
  it("shows one step at a time and keeps it until it is passed", () => {
    expect(now("2027-04-02")).toEqual(["before", 0]);
    expect(now("2027-04-05")).toEqual(["step", 0]);
    expect(now("2027-04-14")).toEqual(["step", 0]);
  });
  it("opens the next step on the Monday after a pass, and a pass can be taken back", () => {
    expect(now("2027-04-11", [0, true, "2027-04-07"])).toEqual(["passed", 0]);
    expect(now("2027-04-12", [0, true, "2027-04-07"])).toEqual(["step", 1]);
    expect(now("2027-04-08", [0, true, "2027-04-07"], [0, false, "2027-04-08"])).toEqual(["step", 0]);
  });
  it("puts the light week in the way of nothing, and finishes", () => {
    expect(now("2027-04-21", [0, true, "2027-04-07"])).toEqual(["light", null]);
    expect(now("2027-04-26", [0, true, "2027-04-07"])).toEqual(["step", 1]);
    const all: [number, boolean, string][] = [[0, true, "2027-04-07"], [1, true, "2027-04-14"], [2, true, "2027-04-28"]];
    expect(now("2027-04-30", ...all)).toEqual(["passed", 2]);
    expect(now("2027-05-03", ...all)).toEqual(["done", null]);
    expect(lightWeekChoices(track)).toEqual(["2027-04-05", "2027-04-12", "2027-04-19", "2027-04-26"]);
  });
  it("keeps results when the track is saved again", () => {
    const [t] = foldTracks([rec("track.set", track, "2027-04-01"), rec("track.result", { step: 0, passed: true }, "2027-04-07"), rec("track.set", { ...track, lightWeek: null }, "2027-04-08")]);
    expect(t!.lightWeek).toBeNull();
    expect(t!.passedAt).toEqual([at("2027-04-07"), null, null]);
  });
  it("refuses bad tracks, links that are not web pages, and bad results", () => {
    const ok = (change: object) => validateRecord(rec("track.set", { ...track, ...change } as TrackBody, "2027-04-01")).ok;
    expect(ok({})).toBe(true);
    expect(ok({ steps: [{ ...step(1), resource: { name: "Guide", url: "https://example.com/a" } }] })).toBe(true);
    expect(ok({ steps: [{ ...step(1), resource: { name: "Guide", url: "javascript:alert(1)" } }] })).toBe(false);
    expect(ok({ start: "2027-04-06" })).toBe(false);
    expect(ok({ steps: [] })).toBe(false);
    expect(ok({ light: undefined })).toBe(false);
    expect(validateRecord(rec("track.result", { step: -1, passed: true }, "2027-04-07")).ok).toBe(false);
  });
  it("loads with a routine file, which may also have no plan", () => {
    const file = { format: "entelechy-week", version: 1, activities: [], days: [] };
    expect(parseWeekFile(JSON.stringify(file)).tracks).toEqual([]);
    expect(parseWeekFile(JSON.stringify({ ...file, tracks: [{ id: T, ...track }] })).tracks).toEqual([{ id: T, body: track }]);
    expect(() => parseWeekFile(JSON.stringify({ ...file, tracks: [{ id: T, ...track, start: "2027-04-06" }] }))).toThrow("Pottery");
  });
});
