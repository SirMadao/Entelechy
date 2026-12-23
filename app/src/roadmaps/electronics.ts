import { toPages } from "./index";

export const PAGES = toPages(import.meta.glob<string>("./pages/electronics/*.md", { query: "?raw", import: "default", eager: true }));
