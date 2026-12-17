import { foldActivities } from "../chronos";
import { exerciseNames, foldAthlete } from "../athlete";
import { foldSport } from "../sport";
import type { EntRecord } from "../records";
import type { NexusWorld } from "./actions";

/** What Nexus needs to know on the device to understand Dan. It stays on the device. */
export function nexusWorld(records: readonly EntRecord[], now: number): NexusWorld {
  return {
    now,
    activities: foldActivities(records).active,
    tests: foldSport(records).tests,
    exercises: exerciseNames(foldAthlete(records).workouts),
  };
}
