/** A note or a character: a page to write on. It saves by itself. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chapterLabel, chapterRows, creditOf, MAX_ENTRY_TEXT, MAX_ENTRY_TITLE, randomQuote, wordCount, type EntryBody } from "../../../shared/src/athena";
import { newId } from "../../../shared/src/ids";
import { EMPTY_ENTRY, remove, saveEntry } from "../db/athena";
import { db, sync } from "../state";
import { hrefs, type Ath } from "./Athena";
import { SourceSelect } from "./AthenaAdd";
import { Icon } from "./Icon";
import { useNamePage } from "./pageTitle";

/** Each save is a whole new record, so wait for a pause in typing rather than saving every letter. */
const PAUSE_MS = 4000;

export function NotePage({ ath, q }: { ath: Ath; q: URLSearchParams }) {
  const asked = q.get("note")!;
  const [id] = useState(() => (asked === "new" ? newId() : asked));
  const entry = ath.entries.find((e) => e.id === id);
  const [draft, setDraft] = useState<EntryBody | null>(() => entry ?? (asked === "new" ? {
    ...EMPTY_ENTRY, type: q.get("type") === "character" ? "character" : "note",
    source: ath.sources.find((s) => s.id === q.get("book"))?.id ?? null, chapter: Number(q.get("chapter")) || null,
  } : null));
  const [details, setDetails] = useState(false);
  const [state, setState] = useState<"saved" | "typing" | "empty" | "failed">(entry ? "saved" : "empty");
  const [roll] = useState(() => Math.random());
  const latest = useRef(draft);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const commit = useCallback(async () => {
    clearTimeout(timer.current);
    const body = latest.current;
    if (!dirty.current || !body || !(body.text.trim() || body.title.trim())) return;
    dirty.current = false;
    try {
      await saveEntry(db, body, id);
      sync.soon();
      if (!dirty.current) setState("saved");
      // A new note now has an address of its own, so a reload comes back to it.
      if (location.hash.includes("note=new")) history.replaceState(null, "", hrefs.note(id));
    } catch (err) {
      console.error("Could not save this note", err);
      dirty.current = true;
      setState("failed");
    }
  }, [id]);

  const change = (part: Partial<EntryBody>, now = false) => {
    const next = { ...latest.current!, ...part };
    latest.current = next;
    dirty.current = true;
    setDraft(next);
    setState(next.text.trim() || next.title.trim() ? "typing" : "empty");
    clearTimeout(timer.current);
    if (now) void commit();
    else timer.current = setTimeout(() => void commit(), PAUSE_MS);
  };

  // Leaving the page, the app or the screen saves at once.
  useEffect(() => {
    const leave = () => void commit();
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", leave); window.removeEventListener("pagehide", leave); leave(); };
  }, [commit]);
  // Take in a change from another device, unless Dan is part-way through his own.
  useEffect(() => {
    const mine = latest.current;
    if (!entry || dirty.current || (mine && mine.text === entry.text && mine.title.trim() === entry.title && mine.source === entry.source && mine.chapter === entry.chapter && mine.folder === entry.folder && mine.type === entry.type)) return;
    latest.current = entry;
    setDraft(entry);
  }, [entry]);

  const source = ath.sources.find((s) => s.id === draft?.source);
  const beside = useMemo(() => {
    if (source?.type === "book") return chapterRows(source, ath.entries).flatMap((r) => (r.note ? [r.note] : [])).slice(0, 6);
    return ath.entries.filter((e) => e.type !== "quote" && (source ? e.source === source.id : !e.source)).slice(0, 6);
  }, [ath.entries, source]);
  const quote = useMemo(() => randomQuote(ath.entries, roll), [ath.entries, roll]);
  useNamePage(source?.title ?? (draft?.type === "character" ? "Character" : "Note"));
  if (!draft) return <section className="panel"><p>This note has been deleted. <a href={hrefs.notes}>Go to your notes</a></p></section>;

  const character = draft.type === "character";
  const next = draft.chapter ? draft.chapter + 1 : null;
  const nextNote = next && ath.entries.find((e) => e.type === "note" && e.source === draft.source && e.chapter === next);
  return <div className="note-page">
    <section className="panel note">
      <div className="panel-head"><h2>{character ? "Character" : chapterLabel(draft.chapter, true) || "Note"}</h2>
        <span className="save-state" data-state={state} role="status">{{ saved: "✓ Saved", typing: "Saving…", empty: "", failed: "Not saved. Keep this page open." }[state]}</span></div>
      <input className="note-title" aria-label={character ? "Character's name" : "Title"} placeholder={character ? "Their name" : draft.chapter ? "Name this chapter (optional)" : "Title (optional)"} maxLength={MAX_ENTRY_TITLE}
        value={draft.title} onChange={(e) => change({ title: e.target.value })} onBlur={() => void commit()} />
      {source && <p className="note-from">{source.deleted ? source.title : <a href={hrefs.book(source.id)}>{source.title}</a>}{draft.chapter ? ` / ${chapterLabel(draft.chapter, true)}` : ""}</p>}
      <div className="note-tools">
        {source && !source.deleted && <button onClick={() => { void commit(); ath.read(source); }}><Icon name="play" />Read</button>}
        <button onClick={() => { void commit(); ath.add({ kind: "quote", ...(draft.source ? { source: draft.source } : {}) }); }}><Icon name="quote" />Quote</button>
        <button aria-expanded={details} onClick={() => setDetails(!details)}><Icon name="note" />Details</button></div>
      {details && <div className="note-details">
        <label>Kind<select value={draft.type} onChange={(e) => change({ type: e.target.value as "note" | "character" }, true)}><option value="note">Note</option><option value="character">Character</option></select></label>
        <label>From<SourceSelect ath={ath} value={draft.source} onChange={(id) => change({ source: id, chapter: null }, true)} /></label>
        {source?.type === "book" && !character && <label>Chapter<input type="number" min={1} max={999} value={draft.chapter ?? ""} onChange={(e) => { const n = Math.floor(Number(e.target.value)); change({ chapter: n > 0 && n < 1000 ? n : null }); }} /></label>}
        <label>Folder<select value={draft.folder ?? ""} onChange={(e) => change({ folder: e.target.value || null }, true)}><option value="">{source?.folder ? "With its book" : "Not filed"}</option>{ath.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        {entry && <button className="danger" onClick={() => {
          if (!window.confirm("Delete this note?")) return;
          clearTimeout(timer.current);
          dirty.current = false;
          void ath.run(() => remove(db, "entry", id)).then((ok) => { if (ok) location.hash = source && !source.deleted ? hrefs.book(source.id) : hrefs.notes; });
        }}>Delete</button>}
      </div>}
      <textarea className="note-text" aria-label={character ? "About them" : "Note"} autoFocus={!entry} maxLength={MAX_ENTRY_TEXT} placeholder="Write freely…" value={draft.text}
        onChange={(e) => change({ text: e.target.value })} onBlur={() => void commit()} />
      <div className="note-foot"><span>{wordCount(draft.text)} words</span>
        {next && source && !source.deleted && !character && <a className="button" href={nextNote ? hrefs.note(nextNote.id) : hrefs.newNote("note", source.id, next)}>{nextNote ? "Next chapter →" : "+ Next chapter"}</a>}</div>
    </section>
    <div>
      {beside.length > 0 && <section className="panel"><h2>{source?.type === "book" ? "Chapter notes" : source ? "More on this" : "Loose notes"}</h2>
        {source && <strong className="beside-title">{source.title}</strong>}
        <ul className="beside">{beside.map((e) => <li key={e.id}><a href={hrefs.note(e.id)} aria-current={e.id === id ? "page" : undefined}>{e.chapter && <span>{chapterLabel(e.chapter)}</span>}{e.title || e.text.trim().slice(0, 60)}</a></li>)}</ul>
        {source && !source.deleted && <a className="button wide" href={hrefs.book(source.id)}>Open the {source.type} →</a>}</section>}
      {quote && <section className="panel side-quote"><h2>Transmission</h2><blockquote>“{quote.text}”</blockquote><a href={hrefs.quote(quote.id)}>{creditOf(quote, ath.sources) || "Open quote"}</a></section>}
    </div>
  </div>;
}
