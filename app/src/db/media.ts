/**
 * Piano takes, project photos (D-082) and recorded talks (D-092) stay on this device. Pictures in
 * notebook pages (D-088) are copied to Dan's other devices by ./pictures.ts.
 * They have a database of their own, so nothing about them can disturb the
 * records in ./db.ts.
 */
import Dexie, { type EntityTable } from "dexie";
import { newId } from "../../../shared/src/ids";

interface Media { id: string; /** The piece or project it belongs to. */ owner: string; at: number; blob: Blob }
export interface Take extends Media { kind: "take"; bars: [number, number]; bpm: number | null; seconds: number; /** Loudness from 0 to 1, for drawing the sound. */ peaks: number[] }
export interface Photo extends Media { kind: "photo" }
/** A recorded talk. `owner` is the talk. */
export interface Recording extends Media { kind: "talk" }
/** `sent` is 1 once the server has it. */
export interface Picture { id: string; at: number; blob: Blob; sent: 0 | 1 }

export const media = new Dexie("entelechy-media") as Dexie & { items: EntityTable<Take | Photo | Recording, "id">; pictures: EntityTable<Picture, "id"> };
media.version(1).stores({ items: "id, owner" });
media.version(2).stores({ items: "id, owner", pictures: "id, sent" });

export const PEAKS = 56;
/** How loud each slice of a recording is, against its loudest. */
export function peaksOf(samples: Float32Array, count = PEAKS): number[] {
  const size = Math.max(1, Math.floor(samples.length / count));
  const loud = Array.from({ length: count }, (_, i) => {
    let sum = 0;
    const part = samples.subarray(i * size, (i + 1) * size);
    for (const v of part) sum += v * v;
    return Math.sqrt(sum / Math.max(1, part.length));
  });
  const most = Math.max(...loud);
  return loud.map((v) => (most > 0 ? Math.round((v / most) * 100) / 100 : 0));
}

export async function saveTake(owner: string, blob: Blob, about: Pick<Take, "bars" | "bpm" | "seconds">): Promise<void> {
  const audio = new AudioContext();
  let peaks: number[] = [];
  let seconds = about.seconds;
  try {
    const sound = await audio.decodeAudioData(await blob.arrayBuffer());
    peaks = peaksOf(sound.getChannelData(0));
    seconds = sound.duration;
  } catch { /* Still worth keeping: it plays, and only the drawing is missing. */ } finally { void audio.close(); }
  const take: Take = { id: newId(), kind: "take", owner, at: Date.now(), blob, ...about, seconds, peaks };
  await media.items.add(take);
}

export async function saveRecording(talk: string, blob: Blob): Promise<void> {
  await media.items.add({ id: newId(), kind: "talk", owner: talk, at: Date.now(), blob });
}

const MAX_SIDE = 1600;
/** Saves a photo at a sensible size: a phone's own can be 10 MB. */
export async function savePhoto(owner: string, file: Blob): Promise<void> {
  const image = await createImageBitmap(file).catch(() => { throw new Error("That file could not be opened as a picture. Try a JPEG or PNG."); });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("That picture could not be saved.");
  await media.items.add({ id: newId(), kind: "photo", owner, at: Date.now(), blob });
}
