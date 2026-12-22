/** Whether Athlete is following the normal or the exam-weeks plan. Kept on this device only. */
import type { PlanMode } from "../../shared/src/plans";

const MODE_KEY = "entelechy.athlete.plan";
export const savedMode = (): PlanMode => { try { return localStorage.getItem(MODE_KEY) === "exam" ? "exam" : "normal"; } catch { return "normal"; } };
export const saveMode = (mode: PlanMode) => { try { localStorage.setItem(MODE_KEY, mode); } catch { /* device only */ } };
