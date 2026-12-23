/**
 * The page editor (D-088): Dan types straight on the page, as in Obsidian. The
 * text underneath stays plain Markdown. Each mark is hidden, or drawn as what
 * it means, until the caret is in it.
 */
import { defaultKeymap, history, historyKeymap, isolateHistory } from "@codemirror/commands";
import { Annotation, EditorSelection, EditorState, Prec, StateEffect, StateField, type Range } from "@codemirror/state";
import { Decoration, EditorView, keymap, placeholder, WidgetType, type Command, type DecorationSet } from "@codemirror/view";
import { positionOf, seenFromBlack, type Position } from "../../../shared/src/chess-board";
import { cellsOf, inline, lineOf, linesOf, linkBeing, MAX_PAGE_TEXT, nextMark, ticksIn, type Inline, type LineKind } from "../../../shared/src/notebook";
import { pictureMark, type PictureSize } from "../../../shared/src/pictures";
import { findPicture, isSent, savePicture } from "../db/pictures";
import { sync } from "../state";
import { boardElement } from "./chessBoard";

export interface LinkMenu { typed: string; left: number; top: number }
/** What the editor needs from the page round it. It is read at the time of use, so it can change freely. */
export interface Host {
  /** Where a link to a page goes, and whether that page exists yet. */
  link(name: string): { href: string; missing: boolean };
  changed(text: string): void;
  left(): void;
  menu(menu: LinkMenu | null): void;
  /** Enter, Escape or an arrow while a link to `typed` is being written. True if it was used. */
  menuKey(key: "Enter" | "ArrowUp" | "ArrowDown" | "Escape", typed: string): boolean;
  openPicture(at: number): void;
  problem(message: string): void;
}

/** Text that came from elsewhere, not from Dan's typing here. */
const outside = Annotation.define<boolean>();
const focusChanged = StateEffect.define<boolean>();
/** Pages were added, renamed or deleted, so links are drawn again. */
const linksChanged = StateEffect.define<null>();

/* ---------- What is drawn in place of the marks ---------- */

function tag<K extends keyof HTMLElementTagNameMap>(name: K, className = "", ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(name);
  if (className) el.className = className;
  el.append(...children);
  return el;
}
const linkAttributes = (x: Extract<Inline, { dest: string }>, host: Host): Record<string, string> => {
  if (x.kind === "url") return { href: x.dest, class: "nb-link" };
  const { href, missing } = host.link(x.dest);
  return { href, class: missing ? "nb-link nb-missing" : "nb-link", ...(missing ? { title: "Make this page" } : {}) };
};
/** Words in a table cell. Everything is added as text, never as HTML, so nothing in a page can run. */
const drawWords = (text: string, host: Host): Node[] => inline(text).map((x) => {
  if (x.kind === "text") return document.createTextNode(x.text);
  if (x.kind === "picture") return drawPicture(x.id, x.size);
  const el = tag(x.kind === "bold" ? "strong" : x.kind === "italic" ? "em" : "a", "", x.text);
  if (x.kind === "page" || x.kind === "url") for (const [k, v] of Object.entries(linkAttributes(x, host))) el.setAttribute(k, v);
  return el;
});

const urls = new Map<string, string>();
function drawPicture(id: string, size: PictureSize, shown?: () => void): HTMLElement {
  const img = tag("img"), note = tag("small"), button = tag("button", "nb-pic", img, note);
  button.type = "button";
  button.dataset.size = size;
  button.setAttribute("aria-label", "Open picture");
  img.alt = "";
  img.onload = () => shown?.();
  let stop: (() => void) | undefined, again = false;
  const load = async () => {
    try {
      if (!urls.has(id)) { const blob = await findPicture(id); if (blob) urls.set(id, URL.createObjectURL(blob)); }
      const url = urls.get(id), sent = !!url && await isSent(id);
      if (url && img.src !== url) img.src = url;
      note.textContent = !url ? "This picture hasn’t reached this device yet." : sent || !again ? "" : "Not on your other devices yet";
      if (url && sent) stop?.();
      else if (url && !again) { again = true; setTimeout(() => void load(), 3000); } // it is probably on its way
    } catch (err) { console.error("Could not show a picture", err); note.textContent = "This picture could not be opened."; }
  };
  // Try again after each sync, until it is here and on the server.
  stop = sync.subscribe((s) => { if (s.state === "idle") setTimeout(() => { if (button.isConnected) void load(); else stop?.(); }, 1500); });
  void load();
  return button;
}

class Picture extends WidgetType {
  constructor(readonly id: string, readonly size: PictureSize) { super(); }
  override eq(o: Picture) { return o.id === this.id && o.size === this.size; }
  override toDOM(view: EditorView) { return drawPicture(this.id, this.size, () => view.requestMeasure()); }
  override get estimatedHeight() { return this.size === "small" ? 180 : this.size === "medium" ? 300 : 440; }
  override ignoreEvent() { return false; }
}
class Bullet extends WidgetType {
  override eq() { return true; }
  override toDOM() { const el = tag("span", "nb-mark nb-bullet", "•"); el.setAttribute("aria-hidden", "true"); return el; }
  override ignoreEvent() { return false; }
}
class Tick extends WidgetType {
  constructor(readonly done: boolean, readonly name: string) { super(); }
  override eq(o: Tick) { return o.done === this.done && o.name === this.name; }
  override toDOM(view: EditorView) {
    const box = tag("input");
    box.type = "checkbox";
    this.updateDOM(box);
    box.onclick = () => {
      const line = view.state.doc.lineAt(view.posAtDOM(box)), at = line.text.indexOf("[") + 1;
      view.dispatch({ changes: { from: line.from + at, to: line.from + at + 1, insert: line.text[at] === " " ? "x" : " " }, annotations: isolateHistory.of("full") });
    };
    return box;
  }
  override updateDOM(dom: HTMLElement) { (dom as HTMLInputElement).checked = this.done; dom.setAttribute("aria-label", this.name); return true; }
  override ignoreEvent(e: Event) { return e.type !== "mousedown"; }
}
class Progress extends WidgetType {
  constructor(readonly done: number, readonly of: number) { super(); }
  override eq(o: Progress) { return o.done === this.done && o.of === this.of; }
  override toDOM() {
    const share = this.of ? Math.floor((100 * this.done) / this.of) : 0;
    const fill = tag("i"), bar = tag("div", "", fill);
    fill.style.transform = `scaleX(${share / 100})`;
    for (const [k, v] of Object.entries({ role: "progressbar", "aria-label": "Ticked on this page", "aria-valuenow": share, "aria-valuemin": 0, "aria-valuemax": 100 })) bar.setAttribute(k, String(v));
    return tag("div", "nb-block", tag("div", "nb-progress", bar, tag("span", "", tag("strong", "", `${share}%`), ` (${this.done} of ${this.of})`)));
  }
  override ignoreEvent() { return false; }
}
class Rule extends WidgetType {
  override eq() { return true; }
  override toDOM() { return tag("div", "nb-block nb-rule", tag("hr")); }
  override ignoreEvent() { return false; }
}
class Table extends WidgetType {
  /** `links` changes when pages do, so a link to a page made since is drawn again. */
  constructor(readonly rows: string[], readonly links: number, readonly host: Host) { super(); }
  override eq(o: Table) { return o.links === this.links && o.rows.join("\n") === this.rows.join("\n"); }
  override toDOM() {
    const head = cellsOf(this.rows[0]!), row = (cells: string[], kind: "th" | "td") => tag("tr", "", ...head.map((_, i) => tag(kind, "", ...drawWords(cells[i] ?? "", this.host))));
    return tag("div", "nb-block", tag("div", "nb-table", tag("table", "", tag("thead", "", row(head, "th")), tag("tbody", "", ...this.rows.slice(2).map((r) => row(cellsOf(r), "td"))))));
  }
  override get estimatedHeight() { return this.rows.length * 48; }
  override ignoreEvent() { return false; }
}

/** The boards for one line's links to positions. */
class Boards extends WidgetType {
  constructor(readonly boards: { url: string; caption: string; position: Position }[], readonly black: boolean) { super(); }
  override eq(o: Boards) { const key = (b: Boards) => JSON.stringify([b.black, b.boards.map((x) => [x.url, x.caption])]); return key(o) === key(this); }
  override toDOM() { return tag("div", "nb-block", tag("div", "boards", ...this.boards.map(({ url, caption, position }) => boardElement(position, caption, { url, black: this.black })))); }
  override get estimatedHeight() { return 380; }
  override ignoreEvent() { return true; }
}

/* ---------- Drawing the page ---------- */

const hidden = Decoration.replace({}), faded = Decoration.mark({ class: "nb-faded" });
const HEADING = ["", "nb-h1", "nb-h2", "nb-h3"];

interface Drawn { focused: boolean; links: number; decorations: DecorationSet; atoms: DecorationSet }
function draw(state: EditorState, focused: boolean, links: number, host: Host): Drawn {
  const out: Range<Decoration>[] = [], atoms: Range<Decoration>[] = [];
  const near = (from: number, to: number) => focused && state.selection.ranges.some((r) => r.from <= to && r.to >= from);
  const text = state.doc.toString(), lines = linesOf(text.split("\n")), black = seenFromBlack(text);
  let kindBefore: LineKind = "blank";
  for (let n = 1; n <= state.doc.lines; n++) {
    const line = state.doc.line(n), { kind, mark, level, done } = lines[n - 1]!;
    const before = kindBefore;
    kindBefore = kind;
    if (kind === "table") {
      let last = n;
      while (lines[last]?.kind === "table" && !lines[last]!.head) last++;
      const to = state.doc.line(last).to;
      if (!near(line.from, to)) out.push(Decoration.replace({ block: true, widget: new Table(text.slice(line.from, to).split("\n"), links, host) }).range(line.from, to));
      else for (let i = n; i <= last; i++) out.push(Decoration.line({ class: "nb-source" }).range(state.doc.line(i).from));
      n = last;
      continue;
    }
    if (kind === "progress" || kind === "rule") {
      const t = kind === "progress" ? ticksIn(text) : null;
      if (!near(line.from, line.to)) out.push(Decoration.replace({ block: true, widget: t ? new Progress(t.done, t.of) : new Rule() }).range(line.from, line.to));
      else out.push(Decoration.line({ class: "nb-source" }).range(line.from));
      continue;
    }
    const words = line.from + mark, on = near(line.from, line.to);
    const look = kind === "heading" ? HEADING[level!]! : kind === "quote" ? `nb-quote${before === "quote" ? "" : " nb-first"}${lines[n]?.kind === "quote" ? "" : " nb-last"}`
      : kind === "bullet" || kind === "number" ? "nb-item" : kind === "tick" ? `nb-item nb-tick${done ? " nb-done" : ""}` : kind === "blank" ? "nb-blank" : "";
    const parts = inline(line.text.slice(mark));
    const boards = parts.flatMap((x) => { const position = x.kind === "url" ? positionOf(x.dest) : null; return position && x.kind === "url" ? [{ url: x.dest, caption: x.text === x.dest ? "Position" : x.text, position }] : []; });
    if (boards.length) {
      const widget = new Boards(boards, black);
      // The board has the link's words under it, so a line with nothing else on it isn't shown twice.
      if (kind === "text" && parts.length === 1 && !on) { out.push(Decoration.replace({ block: true, widget }).range(line.from, line.to)); continue; }
      out.push(Decoration.widget({ block: true, side: 1, widget }).range(line.to));
    }
    if (look) out.push(Decoration.line({ class: look }).range(line.from));
    if (mark) {
      // A list keeps its bullet or box unless the caret goes into the mark itself.
      const inside = focused && state.selection.ranges.some((r) => r.from < words && r.to >= line.from && !(r.empty && r.from === line.from));
      if (kind === "bullet") out.push((inside ? Decoration.mark({ class: "nb-mark nb-faded" }) : Decoration.replace({ widget: new Bullet() })).range(line.from, words));
      else if (kind === "tick") out.push((inside ? faded : Decoration.replace({ widget: new Tick(!!done, parts.map((x) => x.text).join("") || "Tick box") })).range(line.from, words));
      else if (kind === "number") out.push(Decoration.mark({ class: "nb-mark" }).range(line.from, words));
      else out.push((on ? faded : hidden).range(line.from, words));
    }
    for (const x of parts) {
      if (x.kind === "text") continue;
      const from = words + x.from, to = words + x.to, a = words + x.a, b = words + x.b;
      if (x.kind === "picture") {
        const whole = Decoration.replace({ widget: new Picture(x.id, x.size) }).range(from, to);
        out.push(whole);
        atoms.push(whole);
        continue;
      }
      const raw = near(from, to), side = raw ? faded : hidden;
      if (a > from) out.push(side.range(from, a));
      if (to > b) out.push(side.range(b, to));
      if (x.kind === "bold" || x.kind === "italic") out.push(Decoration.mark({ tagName: x.kind === "bold" ? "strong" : "em" }).range(a, b));
      else if (x.kind === "page" || x.kind === "url") { const { class: name, ...rest } = linkAttributes(x, host); out.push(Decoration.mark({ tagName: "a", attributes: rest, class: `${name}${raw ? " nb-raw" : ""}` }).range(a, b)); }
    }
  }
  return { focused, links, decorations: Decoration.set(out, true), atoms: Decoration.set(atoms, true) };
}

/* ---------- Typing ---------- */

const enter: Command = (view) => {
  const { state } = view, { main } = state.selection, line = state.doc.lineAt(main.head);
  const { mark } = lineOf(line.text);
  if (!main.empty || state.selection.ranges.length > 1 || main.head < line.from + mark) return false;
  const next = nextMark(line.text);
  if (next === null) return false;
  // Enter on an empty item ends the list.
  if (next === "") view.dispatch({ changes: { from: line.from, to: line.to }, userEvent: "input" });
  else view.dispatch({ changes: { from: main.head, insert: `\n${next}` }, selection: { anchor: main.head + 1 + next.length }, scrollIntoView: true, userEvent: "input" });
  return true;
};
/** Backspace straight after a mark takes the whole mark away. */
const backspace: Command = (view) => {
  const { main } = view.state.selection, line = view.state.doc.lineAt(main.head), { mark } = lineOf(line.text);
  if (!main.empty || !mark || main.head !== line.from + mark) return false;
  view.dispatch({ changes: { from: line.from, to: main.head }, userEvent: "delete.backward" });
  return true;
};
/** Puts marks round the selection, or takes them away if they are there. */
export function wrap(view: EditorView, mark: string): void {
  const { state } = view, n = mark.length;
  view.dispatch(state.changeByRange((r) => {
    if (state.sliceDoc(r.from - n, r.from) === mark && state.sliceDoc(r.to, r.to + n) === mark) return { changes: [{ from: r.from - n, to: r.from }, { from: r.to, to: r.to + n }], range: EditorSelection.range(r.from - n, r.to - n) };
    return { changes: [{ from: r.from, insert: mark }, { from: r.to, insert: mark }], range: EditorSelection.range(r.from + n, r.to + n) };
  }), { userEvent: "input", scrollIntoView: true });
  view.focus();
}
const KINDS: Partial<Record<LineKind, string>> = { heading: "## ", bullet: "- ", tick: "- [ ] ", quote: "> " };
/** Makes each chosen line a heading, list item, tick box or highlight, or plain again. */
export function turnInto(view: EditorView, kind: LineKind): void {
  const { state } = view, { from, to } = state.selection.main, first = state.doc.lineAt(from).number, last = state.doc.lineAt(to).number;
  const lines = Array.from({ length: last - first + 1 }, (_, i) => state.doc.line(first + i)).filter((l) => l.text.trim() || first === last);
  const off = lines.every((l) => lineOf(l.text).kind === kind);
  const changes = state.changes(lines.map((l) => ({ from: l.from, to: l.from + lineOf(l.text).mark, insert: off ? "" : KINDS[kind]! })));
  view.dispatch({ changes, selection: { anchor: changes.mapPos(state.selection.main.anchor, 1), head: changes.mapPos(state.selection.main.head, 1) }, userEvent: "input", scrollIntoView: true });
  view.focus();
}
export function startLink(view: EditorView): void {
  const { from, to } = view.state.selection.main;
  view.dispatch({ changes: { from, to, insert: `[[${view.state.sliceDoc(from, to).replace(/\n/g, " ")}` }, selection: { anchor: to + 2 }, userEvent: "input", scrollIntoView: true });
  view.focus();
}
const linkAtCaret = ({ selection: { main }, doc }: EditorState) => (main.empty ? linkBeing(doc.toString(), main.head) : null);
/** Finishes the link being typed. */
export function chooseLink(view: EditorView, title: string): void {
  const at = view.state.selection.main.head, link = linkBeing(view.state.doc.toString(), at);
  if (!link) return;
  const insert = `[[${title}]]`, to = view.state.sliceDoc(at, at + 2) === "]]" ? at + 2 : at;
  view.dispatch({ changes: { from: link.from, to, insert }, selection: { anchor: link.from + insert.length }, userEvent: "input.complete", scrollIntoView: true });
  view.focus();
}

/** The selection, or if the caret is inside a link or other marks, the place straight after them, so a picture never splits one. */
function clearOfMarks(state: EditorState): { from: number; to: number } {
  const { main } = state.selection, line = state.doc.lineAt(main.head), { mark } = lineOf(line.text), at = main.head - line.from - mark;
  const x = main.empty ? inline(line.text.slice(mark)).find((i) => i.kind !== "text" && i.from < at && at < i.to) : undefined;
  const to = x && line.from + mark + x.to;
  return to === undefined ? main : { from: to, to };
}
/** Saves pictures and puts each on a line of its own where the caret is. */
export async function addPictures(view: EditorView, files: readonly File[], host: Host): Promise<void> {
  for (const file of files) {
    let id: string;
    try { id = await savePicture(file); } catch (err) { host.problem(err instanceof Error ? err.message : "That picture could not be saved."); continue; }
    const { state } = view, at = clearOfMarks(state);
    const line = state.doc.lineAt(at.from);
    const before = line.text.slice(0, at.from - line.from).trim() ? "\n" : "", rest = state.sliceDoc(at.to, at.to + 1);
    const insert = `${before}${pictureMark(id)}${rest === "\n" ? "" : "\n"}`;
    // The caret goes to the line under the picture, ready to write about it.
    view.dispatch({ changes: { from: at.from, to: at.to, insert }, selection: { anchor: at.from + insert.length + (rest === "\n" ? 1 : 0) }, userEvent: "input.paste", scrollIntoView: true });
  }
}
/** The picture drawn at a place in the text, and where its mark starts and ends. */
export function pictureAt(state: EditorState, at: number): { from: number; to: number; id: string; size: PictureSize } | null {
  if (at > state.doc.length) return null;
  const line = state.doc.lineAt(at), { mark } = lineOf(line.text), x = inline(line.text.slice(mark)).find((i) => i.kind === "picture" && line.from + mark + i.from === at);
  return x?.kind === "picture" ? { from: at, to: line.from + mark + x.to, id: x.id, size: x.size } : null;
}
export const picturesFrom = (data: DataTransfer | null): File[] => [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));

/** Replaces the text with what another device saved, leaving the caret where it was. */
export function takeIn(view: EditorView, text: string): void {
  const now = view.state.doc.toString(), next = text.replace(/\r\n?/g, "\n");
  if (now === next) return;
  let a = 0, end = 0;
  while (a < Math.min(now.length, next.length) && now[a] === next[a]) a++;
  while (end < Math.min(now.length, next.length) - a && now[now.length - 1 - end] === next[next.length - 1 - end]) end++;
  view.dispatch({ changes: { from: a, to: now.length - end, insert: next.slice(a, next.length - end) }, annotations: outside.of(true) });
}
export const redrawLinks = (view: EditorView) => view.dispatch({ effects: linksChanged.of(null) });

export function openEditor(parent: HTMLElement, text: string, host: Host): EditorView {
  const drawn = StateField.define<Drawn>({
    create: (state) => draw(state, false, 0, host),
    update(old, tr) {
      let { focused, links } = old;
      for (const e of tr.effects) { if (e.is(focusChanged)) focused = e.value; if (e.is(linksChanged)) links++; }
      return tr.docChanged || tr.selection || focused !== old.focused || links !== old.links ? draw(tr.state, focused, links, host) : old;
    },
    provide: (f) => [EditorView.decorations.from(f, (d) => d.decorations), EditorView.atomicRanges.of((v) => v.state.field(f).atoms)],
  });
  const key = (name: "Enter" | "ArrowUp" | "ArrowDown" | "Escape") => ({ key: name, run: (view: EditorView) => { const link = linkAtCaret(view.state); return !!link && host.menuKey(name, link.typed); } });
  const linkUnder = (e: Event) => (e.target as Element).closest?.<HTMLAnchorElement>("a.nb-link:not(.nb-raw)") ?? null;
  const showMenu = (view: EditorView) => {
    const link = view.hasFocus ? linkAtCaret(view.state) : null;
    if (!link) { host.menu(null); return; }
    view.requestMeasure({
      key: "nb-menu",
      read: (v) => { const c = v.coordsAtPos(link.from), box = parent.getBoundingClientRect(); return c && { left: c.left - box.left, top: c.bottom - box.top }; },
      write: (c) => { if (c) host.menu({ typed: link.typed, ...c }); },
    });
  };
  return new EditorView({
    parent,
    state: EditorState.create({
      doc: text,
      extensions: [
        drawn, history(), EditorView.lineWrapping, placeholder("Write freely…"),
        EditorView.contentAttributes.of({ "aria-label": "Page text", spellcheck: "true", autocorrect: "on", autocapitalize: "sentences" }),
        EditorView.focusChangeEffect.of((_, focused) => focusChanged.of(focused)),
        EditorState.transactionFilter.of((tr) => { if (!tr.docChanged || tr.annotation(outside) || tr.newDoc.length <= MAX_PAGE_TEXT || tr.newDoc.length <= tr.startState.doc.length) return tr; host.problem("This page is full. Carry on in a new one."); return []; }),
        Prec.highest(keymap.of([key("Enter"), key("ArrowUp"), key("ArrowDown"), key("Escape")])),
        keymap.of([
          { key: "Enter", run: enter }, { key: "Backspace", run: backspace },
          { key: "Mod-b", run: (v) => { wrap(v, "**"); return true; } }, { key: "Mod-i", run: (v) => { wrap(v, "*"); return true; } }, { key: "Mod-k", run: (v) => { startLink(v); return true; } },
          ...defaultKeymap, ...historyKeymap,
        ]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !u.transactions.some((t) => t.annotation(outside))) host.changed(u.state.doc.toString());
          if (u.docChanged || u.selectionSet || u.focusChanged) showMenu(u.view);
        }),
        EditorView.domEventHandlers({
          blur: () => { host.left(); },
          // A link opens and a picture shows, without the caret going there or the phone's keyboard coming up.
          mousedown: (e) => { if (e.button !== 0 || !(linkUnder(e) || (e.target as Element).closest?.(".nb-pic, input[type=checkbox]"))) return false; e.preventDefault(); return true; },
          click: (e, view) => {
            const link = linkUnder(e), picture = (e.target as Element).closest?.<HTMLElement>(".nb-pic");
            if (link && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (link.hash && link.origin === location.origin) location.hash = link.hash; else window.open(link.href, "_blank", "noopener,noreferrer"); return true; }
            if (picture && !picture.closest(".nb-table")) { host.openPicture(view.posAtDOM(picture)); return true; }
            return false;
          },
          paste: (e, view) => {
            const files = picturesFrom(e.clipboardData);
            // Copying from Word or Excel gives the words and a picture of them. The words are what is wanted.
            if (!files.length || e.clipboardData!.getData("text/plain").trim()) return false;
            e.preventDefault();
            void addPictures(view, files, host);
            return true;
          },
          drop: (e, view) => {
            const files = picturesFrom(e.dataTransfer);
            if (!files.length) return false;
            e.preventDefault();
            const at = view.posAtCoords({ x: e.clientX, y: e.clientY });
            if (at !== null) view.dispatch({ selection: { anchor: at } });
            view.focus();
            void addPictures(view, files, host);
            return true;
          },
        }),
      ],
    }),
  });
}
