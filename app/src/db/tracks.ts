/** Skill plan storage (D-072): tracks load from the routine file; results are ticked here. */
import { foldTracks, type Track, type TrackBody } from "../../../shared/src/tracks";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export async function loadTracks(db: EntelechyDb): Promise<Track[]> {
  return foldTracks(await db.records.where("kind").anyOf("track.set", "track.result").toArray());
}

export async function setResult(db: EntelechyDb, trackId: string, step: number, passed: boolean, now = Date.now()): Promise<void> {
  await write(db, "track.result", trackId, { step, passed }, { now });
}

/** Moves the light week of every track that has one, or removes it. Results are untouched. */
export async function moveLightWeek(db: EntelechyDb, tracks: readonly Track[], lightWeek: string | null, now = Date.now()): Promise<void> {
  for (const { id, passedAt: _, ...body } of tracks) if (body.light) await write(db, "track.set", id, { ...(body as TrackBody), lightWeek }, { now });
}
