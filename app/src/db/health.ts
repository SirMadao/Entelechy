/** Health records from the iPhone (D-084). The app only reads them: the Worker makes them. */
import { foldHealth, HEALTH_KINDS, type Health } from "../../../shared/src/health";
import type { EntelechyDb } from "./db";

export const loadHealth = async (db: EntelechyDb): Promise<Health> => foldHealth(await db.records.where("kind").anyOf([...HEALTH_KINDS]).toArray());
