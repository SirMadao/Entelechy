/** One book or article: where Dan is, and everything he has written about it. */
import { useEffect, useRef, useState } from "react";
import { chapterGrid, chapterRows, MAX_SOURCE_AUTHOR, MAX_SOURCE_TITLE, progressOf, seedOf, siteOf, tidyUrl, titleFromUrl, type Source, type SourceType } from "../../../shared/src/athena";
import { remove, saveSource, setPlace } from "../db/athena";
import { db } from "../state";
import { headOf, hrefs, placeText, Writing, type Ath } from "./Athena";
import { Cover } from "./AthenaArt";
import { Icon } from "./Icon";
import { useNamePage } from "./pageTitle";

const TABS = [["chapters", "Chapters"], ["notes", "Notes"], ["characters", "Characters"], ["quotes", "Quotes"]] as const;
type Tab = (typeof TABS)[number][0];

export function BookPage({ ath, source: saved }: { ath: Ath; source: Source }) {
  // Saving takes a moment, so quick taps count from the chapter last asked for, not the one last saved.
  const [asked, setAsked] = useState<{ id: string; chapter: number | null } | null>(null);
  const source = asked?.id === saved.id ? { ...saved, chapter: asked.chapter } : saved;
  useEffect(() => setAsked((a) => (a?.id === saved.id && a.chapter !== saved.chapter ? a : null)), [saved.id, saved.chapter]);
  const book = source.type === "book";
  const [tab, setTab] = useState<Tab>(book ? "chapters" : "notes");
  const [editing, setEditing] = useState(false);
  useNamePage(source.title);
  const mine = ath.entries.filter((e) => e.source === source.id);
  const done = progressOf(source);
  const rows = chapterRows(source, ath.entries);
  const grid = book ? chapterGrid(source, ath.entries) : [];
  const readingThis = ath.open && ath.reading.get(ath.open.id)?.source === source.id;
  const move = (chapter: number | null) => {
    setAsked({ id: source.id, chapter });
    void ath.run(() => setPlace(db, source.id, { chapter, done: false })).then((ok) => { if (!ok) setAsked(null); });
  };

  return <>
    <section className="panel book-head" data-tint={seedOf(source.id) % 5}>
      <Cover source={source} />
      <div>
        <h2>{book ? "Book" : "Article"}</h2>
        {source.author && <p>{source.author}</p>}
        <strong className="book-place">{placeText(source)}</strong>
        {done !== null && <div className="book-progress"><div className="bar" role="progressbar" aria-label="Progress" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${done * 100}%` }} /></div><span>{Math.round(done * 100)}%</span></div>}
        <div className="acts">
          <button className="primary" onClick={() => ath.read(source)}><Icon name="play" />{readingThis ? "Open the timer" : source.chapter ? "Continue reading" : "Start reading"}</button>
          {source.url && <a className="button" href={source.url} target="_blank" rel="noopener noreferrer">Open {siteOf(source.url)}</a>}
          {book && !source.done && <div className="stepper" role="group" aria-label="Chapter">
            <button aria-label="Back a chapter" disabled={!source.chapter} onClick={() => move(source.chapter! > 1 ? source.chapter! - 1 : null)}>−</button><span>Chapter</span>
            <button aria-label="On a chapter" disabled={!!source.chapters && (source.chapter ?? 0) >= source.chapters} onClick={() => move((source.chapter ?? 0) + 1)}>+</button></div>}
          <button onClick={() => setEditing(true)}>Edit {source.type}</button>
        </div>
      </div>
    </section>
    <section className="panel">
      <div className="book-tabs" role="tablist" aria-label="About this title">{TABS.filter(([t]) => book || t !== "chapters").map(([t, label]) =>
        <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{label}</button>)}</div>
      {tab === "chapters" && <>
        {grid.length > 0 && <><nav className="chapter-grid" aria-label="Go to a chapter's note">{grid.map((c) =>
          <a key={c.chapter} href={c.note ? hrefs.note(c.note.id) : hrefs.newNote("note", source.id, c.chapter)} data-noted={!!c.note || undefined} data-read={c.read || undefined} aria-current={c.here ? "step" : undefined}
            aria-label={`Chapter ${c.chapter}: ${c.note ? headOf(c.note) : "write a note"}`} title={c.note ? headOf(c.note) : `Write about chapter ${c.chapter}`}>{c.chapter}</a>)}</nav>
          <p className="grid-key"><span data-noted>Written about</span><span data-read>Read</span><span data-here>You are here</span></p></>}
        {rows.length ? <ul className="chapters">{rows.map((r) => <li key={r.note?.id ?? "here"} data-reading={r.reading || undefined}>
          <a href={r.note ? hrefs.note(r.note.id) : hrefs.newNote("note", source.id, r.chapter)}>
            <span className="num">{String(r.chapter).padStart(2, "0")}</span>
            <span className="body"><strong>{r.note?.title || `Chapter ${r.chapter}`}</strong><small>{r.note ? r.note.text.trim().slice(0, 200) : "Write a note"}</small></span>
            {r.reading && <em>Reading</em>}<span aria-hidden="true">›</span></a></li>)}</ul>
          : <p className="muted">Press + when you start chapter 1, or write a note for any chapter.</p>}
        <a className="button" href={hrefs.newNote("note", source.id, source.chapter ?? 1)}>New chapter note</a>
      </>}
      {tab === "notes" && <><Writing ath={ath} showSource={false} entries={mine.filter((e) => e.type === "note" && (!book || e.chapter === null))} empty={book ? "Notes about the whole book go here." : "Write whatever it made you think."} />
        <a className="button" href={hrefs.newNote("note", source.id)}>New note</a></>}
      {tab === "characters" && <><Writing ath={ath} showSource={false} entries={mine.filter((e) => e.type === "character")} empty="Keep one page per character and add to it as the story unfolds." />
        <a className="button" href={hrefs.newNote("character", source.id)}>New character</a></>}
      {tab === "quotes" && <><Writing ath={ath} showSource={false} entries={mine.filter((e) => e.type === "quote")} empty="No quotes from this one yet." />
        <button onClick={() => ath.add({ kind: "quote", source: source.id })}>Add quote</button></>}
    </section>
    {editing && <SourceDialog ath={ath} source={source} type={source.type} onClose={() => setEditing(false)} />}
  </>;
}

/** Adds a book or article, or changes one: details, place, folder, finished or deleted. */
export function SourceDialog({ ath, source, type: initial, onClose }: { ath: Ath; source: Source | null; type: SourceType; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<SourceType>(source?.type ?? initial);
  const [problem, setProblem] = useState("");
  useEffect(() => dialog.current?.showModal(), []);
  const whole = (v: FormDataEntryValue | null) => (Number(v) > 0 ? Math.floor(Number(v)) : null);

  async function save(form: FormData) {
    const typed = String(form.get("url") ?? "").trim();
    const url = typed ? tidyUrl(typed) : "";
    if (url === null) return setProblem("That link doesn't look like a web address.");
    const title = String(form.get("title")).trim() || (url ? titleFromUrl(url) : "");
    if (!title) return setProblem("Give it a title or a link.");
    const chapters = type === "book" ? whole(form.get("chapters")) : null;
    const chapter = type === "book" ? whole(form.get("chapter")) : null;
    const done = form.get("done") === "on";
    const ok = await ath.run(async () => {
      const id = await saveSource(db, { type, title, author: String(form.get("author")), url, chapters, folder: String(form.get("folder")) || null }, source?.id);
      if (chapter !== (source?.chapter ?? null) || done !== (source?.done ?? false)) await setPlace(db, id, { chapter, done });
      if (!source) location.hash = hrefs.book(id);
    });
    if (ok) onClose();
    else setProblem("That couldn't be saved. Check the details and try again.");
  }

  return <dialog ref={dialog} className="athena-dialog" aria-label={source ? `Edit ${type}` : "Add to the library"} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); void save(new FormData(e.currentTarget)); }}>
      <div className="panel-head"><h2>{source ? `Edit ${type}` : "Add to the library"}</h2><button type="button" aria-label="Close" onClick={onClose}>✕</button></div>
      <div className="scope kinds" role="group" aria-label="Kind">{(["book", "article"] as const).map((t) => <button type="button" key={t} aria-pressed={type === t} onClick={() => setType(t)}>{t === "book" ? "Book" : "Article"}</button>)}</div>
      <label>Title<input name="title" maxLength={MAX_SOURCE_TITLE} defaultValue={source?.title} /></label>
      <label>Author<input name="author" maxLength={MAX_SOURCE_AUTHOR} defaultValue={source?.author} /></label>
      <label>Link<input name="url" inputMode="url" maxLength={2000} defaultValue={source?.url} placeholder="https://" /></label>
      {type === "book" && <div className="pair"><label>Chapter you're on<input name="chapter" type="number" min={1} max={999} defaultValue={source?.chapter ?? ""} /></label>
        <label>Chapters in total<input name="chapters" type="number" min={1} max={999} defaultValue={source?.chapters ?? ""} /></label></div>}
      <label>Folder<select name="folder" defaultValue={source?.folder ?? ""}><option value="">No folder</option>{ath.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      <label className="check"><input type="checkbox" name="done" defaultChecked={source?.done} />Finished</label>
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="acts"><button className="primary grow">Save</button>
        {source && <button type="button" className="danger" onClick={() => {
          if (window.confirm(`Delete ${source.title}? Your notes, characters and quotes from it are kept.`)) void ath.run(() => remove(db, "source", source.id)).then((ok) => { if (ok) { onClose(); location.hash = hrefs.library; } });
        }}>Delete</button>}</div>
    </form>
  </dialog>;
}
