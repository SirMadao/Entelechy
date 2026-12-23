/** Skills storage (D-082): practice sessions on the shared timer, and each skill's log, kept as records. */
import { newId } from "../../../shared/src/ids";
import type { RecordBodies } from "../../../shared/src/records";
import { starterId, starterPlan } from "../../../shared/src/skill-plans";
import { foldSkills, SKILL_KINDS, testLog, type Skill, type SkillBodies, type SkillData, type SkillSessionBody, type TestResult } from "../../../shared/src/skills";
import { foldTracks, type Track } from "../../../shared/src/tracks";
import type { EntelechyDb } from "./db";
import { startSession } from "./timer";
import { write } from "./write";

export interface SkillStore extends SkillData { tracks: Track[]; tests: Map<string, TestResult[]> }

export async function loadSkills(db: EntelechyDb): Promise<SkillStore> {
  const records = await db.records.where("kind").anyOf([...SKILL_KINDS, "track.set", "track.result"]).toArray();
  const tracks = foldTracks(records);
  return { ...foldSkills(records), tracks, tests: new Map(tracks.map((t) => [t.id, testLog(records, t.id)])) };
}

/** Starts the shared focus timer for a skill, so the session and what it was for are saved together. */
export async function startPractice(db: EntelechyDb, about: Omit<SkillSessionBody, "note">, activityId: string, plannedMin: number, now = Date.now()): Promise<string> {
  return db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    const id = await startSession(db, { now, activityId, plannedMin });
    await write(db, "skill.session", id, { ...about, note: "" }, { now });
    return id;
  });
}

type LogKind = Exclude<keyof SkillBodies, "skill.session" | "skill.delete">;
/** Saves one entry of a skill's log, new or changed. */
export async function saveSkill<K extends LogKind>(db: EntelechyDb, kind: K, body: SkillBodies[K], id = newId()): Promise<string> {
  await write(db, kind, id, body as RecordBodies[K]);
  return id;
}
export const deleteSkill = (db: EntelechyDb, id: string) => write(db, "skill.delete", id, {});
export const setUpPlan = (db: EntelechyDb, skill: Skill, start: string) => write(db, "track.set", starterId(skill), starterPlan(skill, start));
