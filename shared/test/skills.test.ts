import { describe, expect, it } from "vitest";
import { ACTIVITIES, foldActivities, londonInstant } from "../src/chronos";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { starterId, starterPlan } from "../src/skill-plans";
import {
  foldSkills, levelOf, mistakeCounts, nextDrill, practiceRows, practiceWeeks, ratingWeeks, shakyRuns, SKILL_INFO, skillActivity, SKILLS, skillTrack, splitTask, testLog, weekMs,
  type GameBody, type PieceBody, type ProjectBody, type SkillSessionBody,
} from "../src/skills";
import { foldTracks, trackNow } from "../src/tracks";

const at = (day: string, hour = 18) => londonInstant(day, hour * 60);
const D = newId(at("2027-04-01"));
const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], day: string, hour = 18): EntRecord<K> =>
  ({ id: newId(at(day, hour)), kind, ref, deviceId: D, createdAt: at(day, hour), body });
const ok = (r: EntRecord) => { const v = validateRecord(r); return v.ok ? "ok" : v.problem; };
const session = (id: string, activityId: string | null, day: string, minutes: number, hour = 18) =>
  ({ id, activityId, confirmed: false, trimEnd: null, events: [{ type: "start" as const, at: at(day, hour) }, { type: "finish" as const, at: at(day, hour) + minutes * 60_000 }] });
const piece: PieceBody = { title: "Night Boat", from: "", bars: "sskku", focus: [3, 4], bpm: 60, cue: "" };
const game = (over: Partial<GameBody> = {}): GameBody => ({ on: "2027-04-07", platform: "Lichess", control: "Rapid", rating: 900, result: "win", mistake: "", ...over });

describe("skills records", () => {
  it("accepts good ones and refuses bad ones", () => {
    expect(ok(rec("piece.set", newId(), piece, "2027-04-07"))).toBe("ok");
    expect(ok(rec("piece.set", newId(), { ...piece, bars: "sx" }, "2027-04-07"))).toBe("bad bars");
    expect(ok(rec("piece.set", newId(), { ...piece, focus: [4, 9] }, "2027-04-07"))).toBe("bad bar range");
    expect(ok(rec("game.set", newId(), game({ rating: null, result: null }), "2027-04-07"))).toBe("nothing logged");
    expect(ok(rec("puzzles.set", newId(), { on: "2027-04-07", solved: 6, tried: 5 }, "2027-04-07"))).toBe("bad puzzle count");
    expect(ok(rec("talk.set", newId(), { title: "Bees", on: "2027-04-07", seconds: 60, score: 11, improve: "", line: "" }, "2027-04-07"))).toBe("bad score");
    expect(ok(rec("skill.session", newId(), { skill: "juggling", track: null, step: null, note: "" } as never, "2027-04-07"))).toBe("bad skill");
    expect(ok(rec("skill.delete", newId(), { why: 1 } as never, "2027-04-07"))).toBe("unexpected field");
  });
  it("has a valid 12-step starter plan for every skill", () => {
    for (const s of SKILLS) {
      expect(ok(rec("track.set", starterId(s), starterPlan(s, "2027-04-05"), "2027-04-01"))).toBe("ok");
      expect(starterPlan(s, "2027-04-05").steps).toHaveLength(12);
    }
  });
});

describe("plans and levels", () => {
  const T = starterId("piano");
  const plan = rec("track.set", T, starterPlan("piano", "2027-04-05"), "2027-04-01");
  const result = (step: number, passed: boolean, day: string, hour?: number) => rec("track.result", T, { step, passed }, day, hour);

  it("lets a plan of Dan's own replace the starter", () => {
    const own = rec("track.set", newId(), { ...starterPlan("piano", "2027-04-05"), steps: starterPlan("piano", "2027-04-05").steps.slice(0, 3) }, "2027-04-02");
    expect(foldTracks([plan])).toHaveLength(1);
    const tracks = foldTracks([plan, own]);
    expect(tracks.map((t) => t.id)).toEqual([own.ref]);
    expect(skillTrack(tracks, "piano")!.steps).toHaveLength(3);
    expect(skillTrack(tracks, "chess")).toBeNull();
  });
  it("keeps retries, and tells one from a pass taken back", () => {
    const records = [plan, result(0, false, "2027-04-06"), result(0, true, "2027-04-08"), result(1, true, "2027-04-13", 9), result(1, false, "2027-04-13", 10)];
    expect(testLog(records, T).map((t) => [t.step, t.passed])).toEqual([[0, false], [0, true]]);
    const track = foldTracks(records)[0]!;
    expect(trackNow(track, "2027-04-14")).toMatchObject({ state: "step", index: 1 });
    expect(levelOf(track, "2027-04-10")).toEqual({ level: 1, of: 12, passed: 1, complete: false });
    expect(levelOf(track, "2027-04-12").level).toBe(2);
  });
  it("shows each week's practice and test", () => {
    const records = [plan, result(0, true, "2027-04-08"), result(1, false, "2027-04-22")];
    const rows = practiceRows([session(newId(), SKILL_INFO.piano.activity, "2027-04-07", 45), session(newId(), SKILL_INFO.piano.activity, "2027-04-20", 30)], new Map(), ACTIVITIES);
    const weeks = practiceWeeks(foldTracks(records)[0]!, rows, testLog(records, T), "2027-04-23");
    expect(weeks.map((w) => [w.label, w.ms / 60_000, w.result])).toEqual([["W1", 45, "pass"], ["W2", 0, null], ["W3", 30, "retry"]]);
    expect(practiceWeeks(foldTracks(records)[0]!, [], [], "2027-04-02").map((w) => w.label)).toEqual(["29/3"]);
  });
  it("cuts a long task to its first sentence", () => {
    expect(splitTask("Solve five knight forks. Name both targets.")).toEqual(["Solve five knight forks.", "Name both targets."]);
    expect(splitTask("Set 0.5 seconds and listen")).toEqual(["Set 0.5 seconds and listen", ""]);
  });
});

describe("practice time", () => {
  it("counts sessions from Skills and Sanctuary once, and holds one over three hours", () => {
    const own = { id: newId(), name: "Electronics", colour: "#ffc15a", kind: "practice" as const, defaultMin: 40 };
    const [a, b, c, other] = [newId(), newId(), newId(), newId()];
    const about = new Map<string, SkillSessionBody>([[b, { skill: "speaking", track: null, step: 2, note: "Slower" }]]);
    const rows = practiceRows([
      session(a, own.id, "2027-04-07", 40), session(b, null, "2027-04-07", 10, 17), session(c, SKILL_INFO.chess.activity, "2027-04-08", 200), session(other, ACTIVITIES[0]!.id, "2027-04-08", 50, 8),
    ], about, [...ACTIVITIES, own]);
    expect(rows.map((r) => [r.skill, r.ms / 60_000, r.note])).toEqual([["chess", 0, ""], ["electronics", 40, ""], ["speaking", 10, "Slower"]]);
    expect(weekMs(rows, "2027-04-05")).toBe(50 * 60_000);
  });
  it("times a skill as Dan's own activity of that name if he has one", () => {
    const own = rec("activity.create", newId(), { name: "Electronics", colour: "#ffc15a", kind: "practice", defaultMin: 40 }, "2027-04-01");
    expect(skillActivity(foldActivities([]).active, "electronics")).toBe(SKILL_INFO.electronics.activity);
    const list = foldActivities([own]);
    expect(skillActivity(list.active, "electronics")).toBe(own.ref);
    expect(list.active.filter((a) => a.name === "Electronics")).toHaveLength(1);
  });
});

describe("each skill's log", () => {
  it("makes the piece saved last the current one, and hides deleted ones", () => {
    const [a, b, c] = [newId(), newId(), newId()];
    const data = foldSkills([
      rec("piece.set", a, piece, "2027-04-01"), rec("piece.set", b, { ...piece, title: "Snow" }, "2027-04-02"), rec("piece.set", c, piece, "2027-04-04"),
      rec("piece.set", a, piece, "2027-04-03"), rec("skill.delete", c, {}, "2027-04-05"),
    ]);
    expect(data.pieces.map((p) => p.id)).toEqual([a, b]);
    expect(shakyRuns("sskksk")).toEqual([[3, 4], [6, 6]]);
  });
  it("keeps every version of a project as its log", () => {
    const p = newId();
    const body: ProjectBody = { title: "Gate", stage: "building", outcome: "", next: "Try 10 cm", step: 9 };
    const [project] = foldSkills([rec("project.set", p, { ...body, stage: "passed" }, "2027-04-09"), rec("project.set", p, body, "2027-04-02")]).projects;
    expect(project).toMatchObject({ stage: "passed", at: at("2027-04-02"), savedAt: at("2027-04-09") });
    expect(project!.log.map((v) => v.stage)).toEqual(["passed", "building"]);
  });
  it("plots the last rating of each week in one pool only", () => {
    const { games } = foldSkills([
      rec("game.set", newId(), game({ on: "2027-04-06", rating: 880 }), "2027-04-06"), rec("game.set", newId(), game({ on: "2027-04-10", rating: 905 }), "2027-04-10"),
      rec("game.set", newId(), game({ on: "2027-04-10", control: "Blitz", rating: 700 }), "2027-04-10", 19), rec("game.set", newId(), game({ on: "2027-04-13", rating: 890 }), "2027-04-13"),
    ]);
    expect(ratingWeeks(games, "Lichess · Rapid")).toEqual([{ on: "2027-04-10", rating: 905 }, { on: "2027-04-13", rating: 890 }]);
  });
  it("suggests a drill only once a mistake has repeated", () => {
    const one = [game({ mistake: "Missed pins" }), game({ mistake: "Loose pieces" }), game()];
    expect(nextDrill(one)).toBeNull();
    expect(mistakeCounts([...one, game({ mistake: "Missed pins" })])[0]).toEqual({ mistake: "Missed pins", games: 2 });
    expect(nextDrill([...one, game({ mistake: "Missed pins" })])!.drill).toBe("Five pins");
  });
});
