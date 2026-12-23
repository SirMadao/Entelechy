/**
 * The roadmaps a notebook offers to add (D-085, D-087). Each is a folder of
 * pages, fetched when it is asked for. Once added they are Dan's own, so a
 * change here never reaches them.
 */
import { pageFromFile } from "../../../shared/src/notebook";
import type { Skill } from "../../../shared/src/skills";

export type RoadmapPage = ReturnType<typeof pageFromFile>;
export const toPages = (files: Record<string, string>): RoadmapPage[] => Object.entries(files).map(([path, text]) => pageFromFile(path.split("/").at(-1)!, text));

export interface Roadmap { /** The page it opens with. */ start: string; about: string; load: () => Promise<{ PAGES: RoadmapPage[] }> }
export const ROADMAPS: Partial<Record<Skill, Roadmap>> = {
  chess: { start: "Chess Roadmap", about: "Five stages, from under 800 to 1600 and beyond, with openings, tactics, middlegame plans, endgames and a weekly routine.", load: () => import("./chess") },
  speaking: { start: "Public Speaking Roadmap", about: "Five stages, from being easy to listen to up to talks for real audiences, with a daily 15 minutes, story and answer structures, a score sheet and topics.", load: () => import("./speaking") },
  philosophy: { start: "Philosophy Roadmap", about: "Five stages, from taking an argument apart to writing philosophy of your own, with big questions, great books, thought experiments and a weekly routine.", load: () => import("./philosophy") },
};
