/**
 * Each skill's notebook (D-085, D-086): sections and pages Dan makes and arranges
 * himself, with [[links]] between pages as in Obsidian. Nothing is required,
 * and writing saves by itself.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { newId } from "../../../shared/src/ids";
import {
  blocks, linkable, linkBeing, linkedFrom, MAX_PAGE_TEXT, MAX_PAGE_TITLE, MAX_SECTION, nameKey, pageFromFile, pageNamed, REVIEWS, searchPages, ticksIn, toggleTick,
  type Inline, type NoteSection, type Page, type PageBody,
} from "../../../shared/src/notebook";
import { SKILL_INFO, type Game, type Skill } from "../../../shared/src/skills";
import { addPages, followRename, savePage, saveSection } from "../db/notebook";
import { deleteSkill } from "../db/skills";
import { db, sync } from "../state";
import { loadModule } from "../update";
import { ROADMAPS } from "../roadmaps";
import { useNamePage } from "./pageTitle";
import { dayOf, FormDialog, hrefs, monthDay, Panel, plural, type Sk } from "./SkillsParts";
import "./SkillsNotebook.css";

const NONE = "none";
const RESULT = { win: "Win", draw: "Draw", loss: "Loss" };
/** "Win against Someone, 9 Feb": a game in words. */
export const gameName = (g: Game) => [`${g.result ? RESULT[g.result] : "Game"}${g.from?.opponent ? ` against ${g.from.opponent}` : ""}`, monthDay(g.on)].join(", ");
const titleOf = (p: Pick<Page, "title" | "text">) => p.title || p.text.trim().split("\n")[0]?.replace(/^[#>\-*\s]+/, "").slice(0, 60) || "Untitled page";
const inSection = (sk: Pick<Sk, "pages">, id: string) => sk.pages.filter((p) => (p.section ?? NONE) === id);

/** Skills with only one skill's pages and sections in it. */
interface Book extends Sk { book: Skill }
const bookOf = (sk: Sk, book: Skill): Book => ({ ...sk, book, pages: sk.pages.filter((p) => p.skill === book), sections: sk.sections.filter((s) => s.skill === book) });

/** The notebook on a skill's own page: its roadmap and its sections, one press away. */
export function NotebookPanel({ sk: all, skill }: { sk: Sk; skill: Skill }) {
  const sk = bookOf(all, skill), roadmap = ROADMAPS[skill], first = roadmap && pageNamed(sk.pages, roadmap.start);
  return <Panel title="Notebook" side={sk.pages.length ? plural(sk.pages.length, "page") : "Your own notes"}>
    {first && ticksIn(first.text).of > 0 && <div className="nb-lead"><Ticked text={first.text} /></div>}
    <ul className="nb-sections">{sk.sections.map((s) => { const n = inSection(sk, s.id).length; return <li key={s.id}><a href={hrefs.notes(skill, `&section=${s.id}`)}><strong>{s.name}</strong><small>{n ? plural(n, "page") : "Empty"}</small></a></li>; })}</ul>
    <div className="acts">{first ? <a className="button" href={hrefs.page(skill, first.id)}>Open the roadmap</a> : roadmap && <a className="button" href={hrefs.notes(skill)}>Get the roadmap</a>}<a className="button" href={hrefs.notes(skill)}>Open notebook</a><a className="button" href={hrefs.newPage(skill)}>New page</a></div>
  </Panel>;
}

export function NotebookPage({ sk: all, skill, q }: { sk: Sk; skill: Skill; q: URLSearchParams }) {
  const sk = bookOf(all, skill);
  const page = q.get("page"), section = q.get("section");
  const open = page ? sk.pages.find((p) => p.id === page) : undefined;
  const here = open ? open.section ?? NONE : section;
  // One ID for each time a new page is asked for. Its address changes once it is saved, without another render.
  const fresh = useMemo(newId, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const isNew = page === "new", id = isNew ? fresh : page;
  return <>
    <div className="sk-bar"><a className="button" href={hrefs.skill(skill)}>Back to {SKILL_INFO[skill].name.toLowerCase()}</a>{(page || section) && <a className="button" href={hrefs.notes(sk.book)}>All sections</a>}</div>
    <div className="nb">
      <nav className="panel nb-side" aria-label="Notebook">
        <a className="nb-top" href={hrefs.notes(sk.book)} aria-current={!page && !section ? "page" : undefined}>All sections</a>
        <ul>{[...sk.sections, ...(inSection(sk, NONE).length ? [{ id: NONE, name: "No section" }] : [])].map((s) => { const pages = inSection(sk, s.id); return <li key={s.id}>
          <a href={hrefs.notes(sk.book, `&section=${s.id}`)} aria-current={here === s.id && !page ? "page" : undefined} data-here={here === s.id || undefined}><span>{s.name}</span><b>{pages.length || ""}</b></a>
          {here === s.id && pages.length > 0 && <ul>{[...pages].sort((a, b) => titleOf(a).localeCompare(titleOf(b), "en-GB", { numeric: true })).map((p) => <li key={p.id}><a href={hrefs.page(sk.book, p.id)} aria-current={p.id === page ? "page" : undefined}>{titleOf(p)}</a></li>)}</ul>}</li>; })}</ul>
      </nav>
      <div className="nb-main">
        {id ? <PageView key={id} sk={sk} id={id} isNew={isNew} q={q} />
          : section ? <SectionView key={section} sk={sk} id={section} /> : <Overview sk={sk} />}
      </div>
    </div>
  </>;
}

const PageList = ({ pages, sk, where }: { pages: readonly Page[]; sk: Book; where?: boolean }) => <ul className="sk-list nb-list">{pages.map((p) => { const t = ticksIn(p.text);
  return <li key={p.id}><div><a href={hrefs.page(sk.book, p.id)}><strong>{titleOf(p)}</strong></a><small>{[where && (sk.sections.find((s) => s.id === p.section)?.name ?? "No section"), t.of > 0 && `${t.done} of ${t.of} ticked`, dayOf(p.savedAt)].filter(Boolean).join(" · ")}</small></div></li>; })}</ul>;

function Overview({ sk }: { sk: Book }) {
  useNamePage(`${sk.book === "speaking" ? "Speaking" : SKILL_INFO[sk.book].name} notebook`);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [told, setTold] = useState("");
  const files = useRef<HTMLInputElement>(null);
  const roadmap = ROADMAPS[sk.book], first = roadmap && pageNamed(sk.pages, roadmap.start);
  const loose = inSection(sk, NONE);
  const found = query.trim() ? searchPages(sk.pages, query) : null;
  async function take(list: FileList | null) {
    if (!list?.length) return;
    const read = await Promise.all([...list].map(async (f) => pageFromFile(f.name, await f.text())));
    const long = read.filter((p) => p.text.length > MAX_PAGE_TEXT).map((p) => p.title);
    let out = { added: 0, skipped: [] as string[] };
    if (!(await sk.run(async () => { out = await addPages(db, sk.book, sk, read.filter((p) => p.text.length <= MAX_PAGE_TEXT)); }))) return;
    tell(out, long);
  }
  const tell = (out: { added: number; skipped: string[] }, long: string[] = []) =>
    setTold([`${plural(out.added, "page")} added.`, out.skipped.length > 0 && `Left out, because you already have a page with that name: ${out.skipped.join(", ")}.`, long.length > 0 && `Too long for one page: ${long.join(", ")}.`].filter(Boolean).join(" "));
  async function addRoadmap() {
    let out = { added: 0, skipped: [] as string[] };
    if (await sk.run(async () => { out = await addPages(db, sk.book, sk, (await loadModule(roadmap!.load)).PAGES); })) tell(out);
  }
  return <>
    {roadmap && <Panel title={roadmap.start} className="nb-start">{first ? <div className="acts">{ticksIn(first.text).of > 0 && <Ticked text={first.text} />}<a className="button" href={hrefs.page(sk.book, first.id)}>Open the roadmap</a></div>
      : <><p>{roadmap.about} Its pages become yours to change however you like.</p>
        <div className="acts"><button className="primary" onClick={() => void addRoadmap()}>Add the roadmap</button></div></>}</Panel>}
    <Panel title="Sections" side={plural(sk.pages.length, "page")}>
      <label className="nb-search">Search your pages<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      {found ? found.length ? <PageList pages={found.slice(0, 40)} sk={sk} where /> : <p className="empty-state">Nothing matches those words.</p>
        : <ul className="nb-sections">{sk.sections.map((s) => { const pages = inSection(sk, s.id); return <li key={s.id}><a href={hrefs.notes(sk.book, `&section=${s.id}`)}><strong>{s.name}</strong><small>{pages.length ? `${plural(pages.length, "page")} · ${titleOf(pages[0]!)}` : "Empty"}</small></a></li>; })}
          {loose.length > 0 && <li><a href={hrefs.notes(sk.book, `&section=${NONE}`)}><strong>No section</strong><small>{plural(loose.length, "page")}</small></a></li>}</ul>}
      <div className="acts"><a className="button primary" href={hrefs.newPage(sk.book)}>New page</a><button onClick={() => setAdding(true)}>Add section</button><button onClick={() => files.current?.click()}>Add pages from files</button></div>
      <input ref={files} hidden type="file" multiple accept=".md,.markdown,.txt,text/markdown,text/plain" aria-label="Pages to add" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
      {told && <p className="muted" role="status">{told}</p>}
    </Panel>
    {sk.pages.length > 0 && !found && <Panel title="Last written"><PageList pages={sk.pages.slice(0, 5)} sk={sk} where /></Panel>}
    {!sk.pages.length && <Panel title="How it works"><ul className="sk-list">{[["Write anything", "A page needs no title or section, and it saves as you type."], ["Link pages", "Type [[ and choose a page. If the page doesn’t exist yet, the link makes it."], ["Make it yours", "Rename, move or delete any section, or add your own."]].map(([a, b]) => <li key={a}><div><strong>{a}</strong><small>{b}</small></div></li>)}</ul></Panel>}
    {adding && <SectionDialog sk={sk} section={null} onClose={() => setAdding(false)} />}
  </>;
}

function SectionDialog({ sk, section, onClose }: { sk: Book; section: NoteSection | null; onClose: () => void }) {
  const [name, setName] = useState(section?.name ?? "");
  const taken = sk.sections.some((s) => s.id !== section?.id && nameKey(s.name) === nameKey(name));
  return <FormDialog title={section ? "Rename section" : "Add section"} ready={!!name.trim() && !taken} onClose={onClose}
    save={() => sk.run(() => saveSection(db, { skill: sk.book, name: name.trim(), order: section?.order ?? Math.max(0, ...sk.sections.map((s) => s.order)) + 10 }, section?.id))}>
    <label>Section name<input autoFocus maxLength={MAX_SECTION} value={name} onChange={(e) => setName(e.target.value)} /></label>
    {taken && <p className="error">You already have a section with that name.</p>}
  </FormDialog>;
}

function SectionView({ sk, id }: { sk: Book; id: string }) {
  const [renaming, setRenaming] = useState(false);
  const at = sk.sections.findIndex((s) => s.id === id), section = sk.sections[at];
  const name = section?.name ?? "No section";
  useNamePage(name);
  const pages = inSection(sk, id);
  /** Between its new neighbours, so one move is one record. */
  const move = (by: -1 | 1) => {
    const next = sk.sections[at + by]!, beyond = sk.sections[at + 2 * by];
    void sk.run(() => saveSection(db, { skill: sk.book, name, order: beyond ? (next.order + beyond.order) / 2 : next.order + 10 * by }, id));
  };
  if (!section && id !== NONE) return <Panel title="Section"><p>This section has been deleted. Its pages are under No section.</p></Panel>;
  return <>
    <Panel title={name} side={plural(pages.length, "page")}>
      {pages.length ? <PageList pages={pages} sk={sk} /> : <p className="empty-state">Nothing here yet. Start a page, or write one anywhere and move it here.</p>}
      <div className="acts"><a className="button primary" href={hrefs.newPage(sk.book, section ? `&section=${id}` : "")}>New page</a></div>
    </Panel>
    {section && <Panel title="Arrange"><div className="acts nb-arrange"><button onClick={() => setRenaming(true)}>Rename section</button><button disabled={at === 0} onClick={() => move(-1)}>Move up</button><button disabled={at === sk.sections.length - 1} onClick={() => move(1)}>Move down</button>
      <button onClick={() => { if (window.confirm(pages.length ? `Delete ${name}? Its ${plural(pages.length, "page")} will be kept under No section.` : `Delete ${name}?`)) void sk.run(() => deleteSkill(db, id)).then((ok) => { if (ok) location.hash = hrefs.notes(sk.book); }); }}>Delete section</button></div></Panel>}
    {renaming && section && <SectionDialog sk={sk} section={section} onClose={() => setRenaming(false)} />}
  </>;
}

/** Each save is a whole new record, so wait for a pause in typing rather than saving every letter. */
const PAUSE_MS = 4000;

function PageView({ sk, id, isNew, q }: { sk: Book; id: string; isNew: boolean; q: URLSearchParams }) {
  const saved = sk.pages.find((p) => p.id === id);
  const [draft, setDraft] = useState<PageBody | null>(() => {
    if (saved) return saved;
    if (!isNew) return null;
    const game = sk.games.find((g) => g.id === q.get("game"));
    const place = game ? REVIEWS : q.get("section");
    return { skill: sk.book, title: linkable(q.get("title") ?? (game ? gameName(game) : "")).slice(0, MAX_PAGE_TITLE), text: "", section: sk.sections.some((s) => s.id === place) ? place : null, game: game?.id ?? null };
  });
  const [writing, setWriting] = useState(!saved);
  const [state, setState] = useState<"saved" | "typing" | "empty" | "failed">(saved ? "saved" : "empty");
  const latest = useRef(draft);
  const dirty = useRef(false);
  const saving = useRef<PageBody | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pages = useRef(sk.pages);
  pages.current = sk.pages;
  /** The name links know this page by. */
  const named = useRef(draft?.title ?? "");
  const text = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  useNamePage(draft ? titleOf(draft) : "Page");

  const commit = useCallback(async () => {
    clearTimeout(timer.current);
    const body = latest.current;
    if (!dirty.current || !body || body === saving.current || !(body.text.trim() || linkable(body.title))) return;
    saving.current = body;
    try {
      await savePage(db, body, id);
      sync.soon();
      if (latest.current === body) { dirty.current = false; setState("saved"); }
      if (location.hash.includes("page=new")) history.replaceState(null, "", hrefs.page(sk.book, id));
    } catch (err) {
      console.error("Could not save this page", err);
      setState("failed");
    }
    if (saving.current === body) saving.current = null;
  }, [id]);
  /** Once a new name is finished, links elsewhere follow it. */
  const settleName = useCallback(async () => {
    await commit();
    const to = linkable(latest.current?.title ?? ""), from = named.current;
    if (!to || to === from) return;
    named.current = to;
    await followRename(db, pages.current, id, from, to).catch((err: unknown) => console.error("Could not update the links to this page", err));
    sync.soon();
  }, [commit, id]);
  const change = (part: Partial<PageBody>, now = false) => {
    const next = { ...latest.current!, ...part };
    latest.current = next;
    dirty.current = true;
    setDraft(next);
    setState(next.text.trim() || next.title.trim() ? "typing" : "empty");
    clearTimeout(timer.current);
    if (now) void commit(); else timer.current = setTimeout(() => void commit(), PAUSE_MS);
  };
  // Leaving the page, the app or the screen saves at once.
  useEffect(() => {
    const leave = () => void settleName();
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", leave); window.removeEventListener("pagehide", leave); leave(); };
  }, [settleName]);
  // Take in a change from another device, unless Dan is part-way through his own.
  useEffect(() => {
    const now = latest.current;
    if (!saved || dirty.current) return;
    // His own save coming back changes nothing, and must not count as the finished name.
    if (now && saved.text === now.text && saved.title === linkable(now.title) && saved.section === now.section && saved.game === now.game) return;
    latest.current = saved;
    named.current = saved.title;
    setDraft(saved);
  }, [saved]);

  if (!draft) return <Panel title="Page"><p>This page has been deleted.</p></Panel>;

  /** Puts text round the selection, or at the start of its line, and keeps the caret in place. */
  const put = (before: string, after = "", atLine = false) => {
    const el = text.current!;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const from = atLine ? value.lastIndexOf("\n", a - 1) + 1 : a;
    const next = atLine ? value.slice(0, from) + before + value.slice(from) : value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b);
    if (next.length > MAX_PAGE_TEXT) return;
    change({ text: next });
    const to = a + before.length;
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(to, atLine ? to : b + before.length); setCaret(to); });
  };
  const link = writing ? linkBeing(draft.text, caret) : null;
  const choices = link ? searchPages(sk.pages.filter((p) => p.id !== id && p.title), link.typed).slice(0, 6) : [];
  const newName = link && linkable(link.typed);
  const choose = (title: string) => {
    const rest = draft.text.slice(caret).replace(/^\]\]/, "");
    const next = `${draft.text.slice(0, link!.from)}[[${title}]]${rest}`, to = link!.from + title.length + 4;
    if (next.length > MAX_PAGE_TEXT) return;
    change({ text: next });
    requestAnimationFrame(() => { text.current?.focus(); text.current?.setSelectionRange(to, to); setCaret(to); });
  };
  const same = draft.title.trim() && pageNamed(sk.pages.filter((p) => p.id !== id), linkable(draft.title));
  const back = linkedFrom(sk.pages, { id, title: draft.title });
  const game = draft.game ? sk.games.find((g) => g.id === draft.game) : undefined;

  return <>
    <section className="panel nb-page" aria-label="Page">
      <div className="nb-bar">
        <label className="sk-inline">Section<select value={draft.section ?? ""} onChange={(e) => change({ section: e.target.value || null }, true)}><option value="">No section</option>{sk.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <span className="nb-state" data-state={state} role="status">{{ saved: "✓ Saved", typing: "Saving…", empty: "", failed: "Not saved. Keep this page open." }[state]}</span>
        <button className={writing ? "primary" : ""} onClick={() => { if (writing) void settleName(); setWriting(!writing); }}>{writing ? "Done writing" : "Edit page"}</button>
      </div>
      {writing ? <>
        <input className="nb-title" aria-label="Title" placeholder="Title" autoFocus={isNew && !draft.title} maxLength={MAX_PAGE_TITLE} value={draft.title} onChange={(e) => change({ title: e.target.value })} onBlur={() => void settleName()} />
        {same && <p className="error">You already have a page with this name, so a link could open either one.</p>}
        <div className="nb-tools" role="group" aria-label="Add to the page" onMouseDown={(e) => e.preventDefault()}>
          <button onClick={() => put("[[")}>Link a page</button><button onClick={() => put("## ", "", true)}>Heading</button><button onClick={() => put("**", "**")}>Bold</button><button onClick={() => put("- ", "", true)}>List</button><button onClick={() => put("- [ ] ", "", true)}>Tick box</button><button onClick={() => put("> ", "", true)}>Highlight</button></div>
        <textarea ref={text} className="nb-text" aria-label="Page text" autoFocus={!isNew || !!draft.title} maxLength={MAX_PAGE_TEXT} placeholder="Write freely…" value={draft.text}
          onChange={(e) => { setCaret(e.target.selectionStart); change({ text: e.target.value }); }} onSelect={(e) => setCaret(e.currentTarget.selectionStart)} onBlur={() => void commit()}
          onKeyDown={(e) => { if (e.key === "Enter" && link?.typed.trim() && !e.nativeEvent.isComposing) { e.preventDefault(); choose(choices[0]?.title ?? newName!); } }} />
        {link && <div className="nb-choices" role="group" aria-label="Link to" onMouseDown={(e) => e.preventDefault()}>
          <span>{choices.length || newName ? "Link to" : "Type a page’s name"}</span>{choices.map((p) => <button key={p.id} onClick={() => choose(p.title)}>{p.title}</button>)}
          {newName && !pageNamed(choices, newName) && <button onClick={() => choose(newName)}>New page “{newName}”</button>}</div>}
      </> : <div className="nb-read"><h3 className="nb-name">{titleOf(draft)}</h3>
        {draft.text.trim() ? <Read book={sk.book} text={draft.text} pages={sk.pages} section={draft.section} onTick={(line) => change({ text: toggleTick(draft.text, line) })} /> : <p className="empty-state">This page is empty. Press Edit page to write.</p>}</div>}
      {game && <p className="nb-game">About a game: {game.from ? <a href={game.from.url} target="_blank" rel="noreferrer">{gameName(game)} ↗</a> : gameName(game)}</p>}
    </section>
    {back.length > 0 && <Panel title="Linked from" side={plural(back.length, "page")}><PageList pages={back} sk={sk} where /></Panel>}
    {saved && <div className="nb-foot"><button onClick={() => {
      if (!window.confirm(`Delete “${titleOf(draft)}”?`)) return;
      clearTimeout(timer.current);
      dirty.current = false;
      named.current = linkable(latest.current!.title);
      void sk.run(() => deleteSkill(db, id)).then((ok) => { if (ok) location.hash = hrefs.notes(sk.book, draft.section ? `&section=${draft.section}` : ""); });
    }}>Delete page</button></div>}
  </>;
}

/** How much of a page is ticked. */
function Ticked({ text }: { text: string }) {
  const t = ticksIn(text), share = t.of ? Math.floor((100 * t.done) / t.of) : 0;
  return <div className="nb-progress"><div role="progressbar" aria-label="Ticked on this page" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${share / 100})` }} /></div><span><strong>{share}%</strong> ({t.done} of {t.of})</span></div>;
}

/** A page as it reads. Everything is drawn as text, never as HTML, so nothing in a page can run. */
function Read({ book, text, pages, section, onTick }: { book: Skill; text: string; pages: readonly Page[]; section: string | null; onTick: (line: number) => void }) {
  const words = (list: Inline[]): ReactNode => list.map((x, i) => {
    if (x.kind === "page") { const to = pageNamed(pages, x.to); return to ? <a key={i} href={hrefs.page(book, to.id)}>{x.text}</a> : <a key={i} className="nb-missing" title="Make this page" href={hrefs.newPage(book, `&title=${encodeURIComponent(x.to)}${section ? `&section=${section}` : ""}`)}>{x.text}</a>; }
    if (x.kind === "url") return <a key={i} href={x.to} target="_blank" rel="noreferrer">{x.text}</a>;
    return x.kind === "bold" ? <strong key={i}>{x.text}</strong> : x.kind === "italic" ? <em key={i}>{x.text}</em> : x.text;
  });
  const lines = (list: Inline[][]) => list.map((l, i) => <span key={i} className="nb-line">{words(l)}</span>);
  return <>{blocks(text).map((b, i) => {
    switch (b.kind) {
      case "heading": { const H = (["h3", "h4", "h5"] as const)[b.level - 1]!; return <H key={i}>{words(b.inline)}</H>; }
      case "para": return <p key={i}>{lines(b.lines)}</p>;
      case "quote": return <blockquote key={i}>{lines(b.lines)}</blockquote>;
      case "list": { const items = b.items.map((x, n) => <li key={n}>{words(x)}</li>); return b.ordered ? <ol key={i} start={b.start}>{items}</ol> : <ul key={i}>{items}</ul>; }
      case "ticks": return <ul key={i} className="nb-ticks">{b.items.map((x) => <li key={x.line}><input type="checkbox" checked={x.done} aria-label={x.inline.map((w) => w.text).join("")} onChange={() => onTick(x.line)} /><span>{words(x.inline)}</span></li>)}</ul>;
      case "table": return <div key={i} className="nb-table"><table><thead><tr>{b.head.map((c, n) => <th key={n}>{words(c)}</th>)}</tr></thead><tbody>{b.rows.map((r, n) => <tr key={n}>{b.head.map((_, c) => <td key={c}>{words(r[c] ?? [])}</td>)}</tr>)}</tbody></table></div>;
      case "progress": return <Ticked key={i} text={text} />;
      case "rule": return <hr key={i} />;
    }
  })}</>;
}
