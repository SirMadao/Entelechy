/** Practice list and Transmission quotes storage (R10, D-020, D-022). */
import { newId } from "../../../shared/src/ids";
import { foldPractice, foldQuotes, type PracticeBody, type PracticeItem, type Quote, type QuoteBody } from "../../../shared/src/practice";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export async function loadPractice(db: EntelechyDb): Promise<PracticeItem[]> {
  return foldPractice(await db.records.where("kind").anyOf("practice.create", "practice.edit", "practice.delete").toArray());
}

export async function createPracticeItem(db: EntelechyDb, body: PracticeBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "practice.create", id, { ...body, title: body.title.trim() }, { now });
  return id;
}

export async function editPracticeItem(db: EntelechyDb, id: string, body: PracticeBody, now = Date.now()): Promise<void> {
  await write(db, "practice.edit", id, { ...body, title: body.title.trim() }, { now });
}

export async function deletePracticeItem(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "practice.delete", id, {}, { now });
}

export async function loadQuotes(db: EntelechyDb): Promise<Quote[]> {
  return foldQuotes(await db.records.where("kind").anyOf("quote.create", "quote.delete").toArray());
}

export async function addQuote(db: EntelechyDb, body: QuoteBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "quote.create", id, { text: body.text.trim(), author: body.author.trim() }, { now });
  return id;
}

export async function deleteQuote(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "quote.delete", id, {}, { now });
}
