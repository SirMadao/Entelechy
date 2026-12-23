/** The notebook's storage (D-085): each save of a page or section is a record, so nothing is overwritten. */
import { newId } from "../../../shared/src/ids";
import { linkable, linksIn, nameKey, pageNamed, renameLinks, type NoteSection, type Page, type PageBody, type SectionBody } from "../../../shared/src/notebook";
import type { Skill } from "../../../shared/src/skills";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export const savePage = async (db: EntelechyDb, body: PageBody, id = newId()): Promise<string> => {
  await write(db, "notebook.page", id, { skill: body.skill, title: linkable(body.title), text: body.text, section: body.section, game: body.game });
  return id;
};
export const saveSection = async (db: EntelechyDb, body: SectionBody, id = newId()): Promise<string> => {
  await write(db, "notebook.section", id, { skill: body.skill, name: body.name, order: body.order });
  return id;
};

/** After a page is renamed, every link to it follows, unless another page still has the old name. */
export async function followRename(db: EntelechyDb, pages: readonly Page[], id: string, from: string, to: string): Promise<void> {
  const others = pages.filter((p) => p.id !== id);
  if (!from.trim() || !to.trim() || nameKey(from) === nameKey(to) || pageNamed(others, from)) return;
  for (const p of others) if (linksIn(p.text).some((n) => nameKey(n) === nameKey(from))) await savePage(db, { ...p, text: renameLinks(p.text, from, linkable(to)) }, p.id);
}

/** Adds pages in one go, making sections they name. A page whose name is taken is left out, so nothing of Dan's is replaced. */
export async function addPages(db: EntelechyDb, skill: Skill, have: { pages: readonly Page[]; sections: readonly NoteSection[] }, files: readonly { title: string; section: string; text: string }[], fallback: string | null = null): Promise<{ added: number; skipped: string[] }> {
  const taken = new Set(have.pages.map((p) => nameKey(p.title)));
  const sections = new Map(have.sections.map((s) => [nameKey(s.name), s.id]));
  let order = Math.max(0, ...have.sections.map((s) => s.order));
  const skipped: string[] = [];
  let added = 0;
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    for (const f of files) {
      if (!f.title || taken.has(nameKey(f.title))) { skipped.push(f.title); continue; }
      taken.add(nameKey(f.title));
      if (f.section && !sections.has(nameKey(f.section))) sections.set(nameKey(f.section), await saveSection(db, { skill, name: f.section, order: (order += 10) }));
      await savePage(db, { skill, title: f.title, text: f.text, section: f.section ? sections.get(nameKey(f.section))! : fallback, game: null });
      added++;
    }
  });
  return { added, skipped };
}
