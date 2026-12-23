/** Athena storage (D-078): sources, entries, folders and sections, kept as records. */
import { ATHENA_KINDS, foldAthena, READING_ACTIVITY, type AthenaData, type EntryBody, type FolderBody, type PlaceBody, type SectionBody, type Source, type SourceBody } from "../../../shared/src/athena";
import { newId } from "../../../shared/src/ids";
import type { EntelechyDb } from "./db";
import { startSession } from "./timer";
import { write } from "./write";

export async function loadAthena(db: EntelechyDb): Promise<AthenaData> {
  return foldAthena(await db.records.where("kind").anyOf([...ATHENA_KINDS]).toArray());
}

/** Only the stored fields, so a folded source or entry can be passed straight back with a change. */
const sourceBody = (b: SourceBody): SourceBody =>
  ({ type: b.type, title: b.title.trim(), author: b.author.trim(), url: b.url, chapters: b.chapters, folder: b.folder });
const entryBody = (b: EntryBody): EntryBody => ({
  type: b.type, title: b.title.trim(), text: b.type === "quote" ? b.text.trim() : b.text, source: b.source, chapter: b.source ? b.chapter : null,
  credit: b.credit.trim(), folder: b.folder, section: b.type === "quote" ? b.section : null, favourite: b.type === "quote" && b.favourite,
});
export const EMPTY_ENTRY: EntryBody = { type: "note", title: "", text: "", source: null, chapter: null, credit: "", folder: null, section: null, favourite: false };

export async function saveSource(db: EntelechyDb, body: SourceBody, id = newId()): Promise<string> {
  await write(db, "source.set", id, sourceBody(body));
  return id;
}
export async function saveEntry(db: EntelechyDb, body: EntryBody, id = newId()): Promise<string> {
  await write(db, "entry.set", id, entryBody(body));
  return id;
}
export async function saveFolder(db: EntelechyDb, body: FolderBody, id = newId()): Promise<string> {
  await write(db, "folder.set", id, { name: body.name.trim() });
  return id;
}
export async function saveSection(db: EntelechyDb, body: SectionBody, id = newId()): Promise<string> {
  await write(db, "section.set", id, { name: body.name.trim(), emoji: body.emoji.trim() });
  return id;
}
export const setPlace = (db: EntelechyDb, id: string, place: PlaceBody) => write(db, "source.place", id, { chapter: place.chapter, done: place.done });
export const remove = (db: EntelechyDb, what: "source" | "entry" | "folder" | "section", id: string) => write(db, `${what}.delete`, id, {});

/** Starts the shared focus timer on a book or article, so the session, its XP and its title are saved together. */
export async function startReading(db: EntelechyDb, source: Source, now = Date.now()): Promise<string> {
  return db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    const id = await startSession(db, { now, activityId: READING_ACTIVITY });
    await write(db, "reading.set", id, { source: source.id, chapter: source.chapter }, { now });
    return id;
  });
}

/** Where Dan got to in a session: kept on the session and as his place in the book. */
export async function markReached(db: EntelechyDb, session: string, source: string, place: PlaceBody): Promise<void> {
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    await write(db, "reading.set", session, { source, chapter: place.chapter });
    await setPlace(db, source, place);
  });
}
