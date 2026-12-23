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

/** The books and articles to choose from, most recent first. */
export function SourceSelect({ ath, value, onChange, none = "No book or article", places = false, label = "From" }: { ath: Ath; value: string | null; onChange: (id: string | null) => void; none?: string; places?: boolean; label?: string }) {
  return <select aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
    <option value="">{none}</option>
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
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => dialog.current?.showModal(), []);

  const from = ath.sources.find((s) => s.id === source);
  const writing = kind === "note" || kind === "character" || kind === "quote";
  const ready = writing ? !!(text.trim() || (kind === "character" && name.trim())) : !!name.trim();

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    setProblem("");
    try {
      if (writing) {
        const id = await saveEntry(db, {
          ...EMPTY_ENTRY, type: kind, text, title: kind === "character" ? name : "", source, chapter: kind === "character" ? null : from?.chapter ?? null,
          credit: kind === "quote" ? author : "", section: section || null,
        });
        onSaved({ text: kind === "quote" ? "Quote saved." : kind === "character" ? "Character saved." : `Note saved${from ? ` to ${from.title}` : ""}.`, href: kind === "quote" ? hrefs.quote(id) : hrefs.note(id) });
      } else {
        const url = kind === "book" ? null : tidyUrl(name);
        if (!url && name.trim().length > MAX_SOURCE_TITLE) {
          setProblem(`That is too long for a title. Keep it to ${MAX_SOURCE_TITLE} characters, or paste a link.`);
          setBusy(false);
          return;
        }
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
      {kind === "character" && <input autoFocus aria-label="Character's name" placeholder="Character's name" maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />}
      {writing && <textarea key={kind === "quote" ? "q" : "n"} autoFocus={kind !== "character"} rows={4} maxLength={MAX_ENTRY_TEXT} aria-label={kind === "quote" ? "The quote" : "Your words"}
        placeholder={kind === "quote" ? "Paste the quote" : kind === "character" ? "What do you make of them?" : "What are you thinking?"} value={text} onChange={(e) => setText(e.target.value)} />}
      {writing && <SourceSelect ath={ath} value={source} onChange={setSource} places={kind !== "character"} />}
      {kind === "quote" && <div className="pair"><input aria-label="Who said it" placeholder={from?.author || "Who said it"} maxLength={200} value={author} onChange={(e) => setAuthor(e.target.value)} />
        <SectionSelect ath={ath} value={section} onChange={setSection} /></div>}
      {!writing && <input key={kind} autoFocus aria-label={kind === "book" ? "Title" : "Link or title"} placeholder={kind === "book" ? "Title" : "Paste a link, or type a title"} maxLength={kind === "book" ? MAX_SOURCE_TITLE : 2000} value={name} onChange={(e) => setName(e.target.value)} />}
      {!writing && <div className="pair"><input aria-label="Author" placeholder={kind === "book" ? "Author (optional)" : "Writer (optional)"} maxLength={MAX_SOURCE_AUTHOR} value={author} onChange={(e) => setAuthor(e.target.value)} />
        {kind === "book" && <input aria-label="How many chapters" placeholder="Chapters (optional)" type="number" min={1} max={999} value={chapters} onChange={(e) => setChapters(e.target.value)} />}</div>}
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="acts"><button className="primary grow" disabled={!ready || busy}>Save {KINDS.find(([k]) => k === kind)![1].toLowerCase()}</button><span className="keys" aria-hidden="true"><kbd>Ctrl</kbd> + <kbd>Enter</kbd></span></div>
    </form>
  </dialog>;
}

export const SectionSelect = ({ ath, value, onChange }: { ath: Ath; value: string; onChange: (id: string) => void }) =>
  <select aria-label="Section" value={value} onChange={(e) => onChange(e.target.value)}><option value="">No section</option>
    {ath.sections.map((s) => <option key={s.id} value={s.id}>{s.emoji} {s.name}</option>)}</select>;
