/** The chess roadmap (D-085): pages the notebook offers to add. Once added they are Dan's own, so a change here never reaches them. */
import { pageFromFile } from "../../../shared/src/notebook";

const files = import.meta.glob<string>("../assets/chess-roadmap/*.md", { query: "?raw", import: "default", eager: true });
export const ROADMAP = Object.entries(files).map(([path, text]) => pageFromFile(path.split("/").at(-1)!, text));
