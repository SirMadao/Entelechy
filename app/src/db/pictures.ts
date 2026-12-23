/**
 * Pictures in notebook pages (D-088). Each is saved here first, so it shows at
 * once and offline, then copied to the server for Dan's other devices.
 */
import { newId } from "../../../shared/src/ids";
import { isPictureData, MAX_PICTURE_CHARS, picturesIn } from "../../../shared/src/pictures";
import type { Fetch } from "../sync/client";
import { media } from "./media";
import type { EntelechyDb } from "./db";

const web: Fetch = (path, init) => fetch(path, init);
/** Base64 is a third longer than what it holds, and the address needs a few letters too. */
const MAX_BYTES = Math.floor((MAX_PICTURE_CHARS - 40) * 0.75) - 3;
const KEEP_BYTES = 500_000;
const SIDE = 1600;

export async function toData(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type};base64,${btoa(text)}`;
}
export function fromData(data: string): Blob {
  const [, type, body] = /^data:([^;]+);base64,(.+)$/.exec(data)!;
  return new Blob([Uint8Array.from(atob(body!), (c) => c.charCodeAt(0))], { type: type! });
}

/** A picture at a sensible size. A small screenshot stays exactly as it is, so its writing stays sharp. */
async function fit(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => { throw new Error("That file could not be opened as a picture. Try a JPEG or PNG."); });
  try {
    if (/^image\/(png|webp)$/.test(file.type) && file.size <= KEEP_BYTES && Math.max(image.width, image.height) <= 2400) return file.slice(0, file.size, file.type);
    if (file.type === "image/gif" && file.size <= MAX_BYTES) return file.slice(0, file.size, file.type);
    for (let side = SIDE; side > 200; side *= 0.75) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const pen = canvas.getContext("2d")!;
      const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      let blob = await encode("image/webp");
      // Safari can't write WebP and gives a PNG instead. A JPEG has no see-through parts, so they become the page's dark blue.
      if (blob?.type !== "image/webp") {
        pen.globalCompositeOperation = "destination-over";
        pen.fillStyle = "#07131f";
        pen.fillRect(0, 0, canvas.width, canvas.height);
        blob = await encode("image/jpeg");
      }
      if (blob && blob.size <= MAX_BYTES) return blob;
    }
  } finally { image.close(); }
  throw new Error("That picture could not be saved.");
}

export async function savePicture(file: Blob): Promise<string> {
  const id = newId();
  await media.pictures.add({ id, at: Date.now(), blob: await fit(file), sent: 0 });
  void sendPictures().catch(() => undefined); // it goes with the next sync if not now
  return id;
}

let sending = false;
/** Sends the pictures the server hasn't got. One it can't take stays here and is tried again. */
export async function sendPictures(fetcher: Fetch = web): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    for (const id of await media.pictures.where("sent").equals(0).primaryKeys()) {
      const picture = await media.pictures.get(id);
      if (!picture) continue;
      const res = await fetcher(`/api/pictures/${id}`, { method: "PUT", credentials: "same-origin", headers: { "content-type": "text/plain" }, body: await toData(picture.blob) });
      if (res.ok) await media.pictures.update(id, { sent: 1 });
      else if (res.status === 401 || res.status === 507) return;
      else console.error(`The server refused a picture: ${res.status}`);
    }
  } finally { sending = false; }
}

/** A picture from this device, or from the server the first time it is seen here. Null if neither has it yet. */
export async function findPicture(id: string, fetcher: Fetch = web): Promise<Blob | null> {
  const here = await media.pictures.get(id);
  if (here) return here.blob;
  const res = await fetcher(`/api/pictures/${id}`, { credentials: "same-origin" }).catch(() => null);
  if (!res?.ok) return null;
  const { data } = (await res.json()) as { data?: unknown };
  if (!isPictureData(data)) return null;
  const blob = fromData(data);
  await media.pictures.put({ id, at: Date.now(), blob, sent: 1 });
  return blob;
}
export const isSent = async (id: string) => (await media.pictures.get(id))?.sent !== 0;

/* ---------- Backups ---------- */

export interface PictureCopy { id: string; data: string }
/** Every picture in a page, for the export file, fetching any this device hasn't shown yet. */
export async function picturesForExport(db: EntelechyDb, fetcher: Fetch = web): Promise<{ pictures: PictureCopy[]; missing: number }> {
  const ids = new Set<string>();
  await db.records.where("kind").equals("notebook.page").each((r) => { for (const id of picturesIn(String((r.body as { text?: unknown }).text ?? ""))) ids.add(id); });
  const pictures: PictureCopy[] = [];
  for (const id of ids) { const blob = await findPicture(id, fetcher); if (blob) pictures.push({ id, data: await toData(blob) }); }
  return { pictures, missing: ids.size - pictures.length };
}
/** Puts back pictures this device hasn't got, and sends them all again in case the server lost its copies. */
export async function restorePictures(pictures: readonly PictureCopy[]): Promise<void> {
  for (const p of pictures) await media.pictures.put({ id: p.id, at: Date.now(), blob: fromData(p.data), sent: 0 });
}
