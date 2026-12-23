/**
 * Pictures in notebook pages (D-088). A page holds only "![](picture:ID)".
 * The picture itself is kept beside the records and travels as a data
 * address, which is text, so the Worker never has to unpack it.
 */
/** A row in D1 holds at most 2 MB, so this leaves room to spare: about 1 MB of picture. */
export const MAX_PICTURE_CHARS = 1_400_000;
/** D1's free database stops at 500 MB. Pictures may take this much, so records can always be saved. */
export const MAX_ALL_PICTURES = 300_000_000;
export const PICTURE_SIZES = ["small", "medium", "large"] as const;
export type PictureSize = (typeof PICTURE_SIZES)[number];

export const isPictureId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
/** Only picture formats a browser draws and never runs. SVG is left out because it can hold scripts. */
export const isPictureData = (data: unknown): data is string =>
  typeof data === "string" && data.length <= MAX_PICTURE_CHARS && /^data:image\/(?:webp|jpeg|png|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(data);

const PICTURE = /!\[([^[\]\n]*)\]\(picture:([0-9a-f-]{36})\)/g;
export const pictureMark = (id: string, size: PictureSize = "large") => `![${size === "large" ? "" : size}](picture:${id})`;
/** The pictures a text shows, each once. */
export const picturesIn = (text: string): string[] => [...new Set([...text.matchAll(PICTURE)].map((m) => m[2]!))];
