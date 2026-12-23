/** Quick Add: paste a thought and save. Only the words are ever required. */
import { useEffect, useRef, useState } from "react";
import { chapterLabel, MAX_ENTRY_TEXT, MAX_SOURCE_AUTHOR, MAX_SOURCE_TITLE, tidyUrl, titleFromUrl } from "../../../shared/src/athena";
import { EMPTY_ENTRY, saveEntry, saveSource } from "../db/athena";
import { db } from "../state";
import { hrefs, type Ath } from "./Athena";
import { Icon, type IconName } from "./Icon";

type Kind = "note" | "character" | "quote" | "book" | "link";
export interface AddRequest { kind?: Kind; source?: string }
const KINDS: [Kind, string, IconName][] = [["note", "Note", "note"], ["character", "Character", "character"], ["quote", "Quote", "quote"], ["book", "Book", "athena"], ["link", "Link", "link"]];

const NEW_SOURCE = "new";
/** The books and articles to choose from, most recent first. */
export function SourceSelect({ ath, value, onChange, none = "No book or article", places = false, adding = false }: { ath: Ath; value: string | null; onChange: (id: string | null) => void; none?: string; places?: boolean; /** Offers a new book or article too, as the value NEW_SOURCE. */ adding?: boolean }) {
  return <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
    <option value="">{none}</option>
    {adding && <option value={NEW_SOURCE}>+ A new book or article…</option>}
    {ath.sources.filter((s) => !s.deleted || s.id === value).map((s) => <option key={s.id} value={s.id}>{s.title}{places && s.chapter ? ` · ${chapterLabel(s.chapter)}` : ""}</option>)}
  </select>;
}

export function AddDialog({ ath, request, onClose, onSaved }: { ath: Ath; request: AddRequest; onClose: () => void; onSaved: (s: { text: string; href: string }) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind>(request.kind ?? "note");
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [chapters, setChapters] = useState("");
  // Start on the book Dan came from, or the one the timer is running for.
  const [source, setSource] = useState<string | null>(request.source ?? (ath.open && ath.reading.get(ath.open.id)?.source) ?? null);
  const [section, setSection] = useState("");
  const [fresh, setFresh] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => dialog.current?.showModal(), []);

  const from = ath.sources.find((s) => s.id === source);
  const writing = kind === "note" || kind === "character" || kind === "quote";
  const ready = writing ? !!(text.trim() || (kind === "character" && name.trim())) : !!name.trim();

  async function save() {
    if (!ready || busy) return;
    const title = writing ? (source === NEW_SOURCE ? fresh : "") : name;
    if (title.trim().length > MAX_SOURCE_TITLE && !(kind !== "book" && tidyUrl(title))) {
      setProblem(`That is too long for a title. Keep it to ${MAX_SOURCE_TITLE} characters, or paste a link.`);
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      if (writing) {
        const link = source === NEW_SOURCE ? tidyUrl(fresh) : null;
        const about = source !== NEW_SOURCE ? source : !fresh.trim() ? null
          : await saveSource(db, { type: link ? "article" : "book", title: link ? titleFromUrl(link) : fresh, url: link ?? "", author: "", chapters: null, folder: null });
        // Kept, so trying again after a problem does not add the book twice.
        if (about !== source) { setSource(about); setFresh(""); }
        const id = await saveEntry(db, {
          ...EMPTY_ENTRY, type: kind, text, title: kind === "character" ? name : "", source: about, chapter: kind === "character" ? null : from?.chapter ?? null,
          credit: kind === "quote" ? author : "", section: section || null,
        });
        onSaved({ text: kind === "quote" ? "Quote saved." : kind === "character" ? "Character saved." : `Note saved${from ? ` to ${from.title}` : ""}.`, href: kind === "quote" ? hrefs.quote(id) : hrefs.note(id) });
      } else {
        const url = kind === "book" ? null : tidyUrl(name);
        const id = await saveSource(db, {
          type: kind === "book" ? "book" : "article", title: url ? titleFromUrl(url) : name, url: url ?? "", author,
          chapters: kind === "book" && Number(chapters) > 0 ? Number(chapters) : null, folder: null,
        });
        onSaved({ text: kind === "book" ? "Book added." : "Article added.", href: hrefs.book(id) });
      }
      await ath.run(async () => undefined);
      onClose();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="athena-dialog" aria-label="Quick add" onClose={onClose}
    onCancel={(e) => { if (text.trim().length > 20 && !window.confirm("Close without saving what you wrote?")) e.preventDefault(); }}>
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); } }}>
      <div className="panel-head"><h2>Quick add</h2><button type="button" aria-label="Close" onClick={onClose}>✕</button></div>
      <div className="add-kinds" role="group" aria-label="What to add">{KINDS.map(([k, label, icon]) =>
        <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}><Icon name={icon} />{label}</button>)}</div>
      {kind === "character" && <label>Character's name<input autoFocus maxLength={160} value={name} onChange={(e) => setName(e.target.value)} /></label>}
      {writing && <label>{kind === "quote" ? "The quote" : kind === "character" ? "What do you make of them?" : "Your note"}<textarea key={kind === "quote" ? "q" : "n"} autoFocus={kind !== "character"} rows={3} maxLength={MAX_ENTRY_TEXT} value={text} onChange={(e) => setText(e.target.value)} /></label>}
      {kind === "quote" && <div className="pair"><label>Who said it<input placeholder={from?.author} maxLength={200} value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
        <label>Section<SectionSelect ath={ath} value={section} onChange={setSection} /></label></div>}
      {writing && <label>{kind === "character" ? "Which book are they in?" : kind === "quote" ? "Which book or article is it from?" : "Is it about a book or article?"}<SourceSelect ath={ath} adding value={source} onChange={setSource} places={kind !== "character"} /></label>}
      {writing && source === NEW_SOURCE && <label>Its title, or a link to it<input autoFocus maxLength={2000} value={fresh} onChange={(e) => setFresh(e.target.value)} /></label>}
      {!writing && <label>{kind === "book" ? "Title" : "Link or title"}<input key={kind} autoFocus maxLength={kind === "book" ? MAX_SOURCE_TITLE : 2000} value={name} onChange={(e) => setName(e.target.value)} /></label>}
      {!writing && <div className="pair"><label>{kind === "book" ? "Author" : "Writer"}<input maxLength={MAX_SOURCE_AUTHOR} value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
        {kind === "book" && <label>How many chapters<input type="number" min={1} max={999} value={chapters} onChange={(e) => setChapters(e.target.value)} /></label>}</div>}
      <p className="add-hint">{writing ? "Only the words are needed. The rest can wait." : kind === "book" ? "Only the title is needed." : "Paste a Substack link and the title fills itself in."}</p>
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="acts"><button className="primary grow" disabled={!ready || busy}>Save {KINDS.find(([k]) => k === kind)![1].toLowerCase()}</button><span className="keys" aria-hidden="true"><kbd>Ctrl</kbd> + <kbd>Enter</kbd></span></div>
    </form>
  </dialog>;
}

export const SectionSelect = ({ ath, value, onChange }: { ath: Ath; value: string; onChange: (id: string) => void }) =>
  <select value={value} onChange={(e) => onChange(e.target.value)}><option value="">No section</option>
    {ath.sections.map((s) => <option key={s.id} value={s.id}>{s.emoji} {s.name}</option>)}</select>;
