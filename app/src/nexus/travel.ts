/**
 * Opens and closes things on the screen for Nexus (D-097). It only ever does
 * what a tap on a link, a fold-out or Escape does, so nothing here can change
 * or delete a record.
 */
import type { Move, Place } from "../../../shared/src/nexus";

const plain = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[’'“”"]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const routeOf = (hash: string) => hash.replace(/^#\/?/, "").split("?")[0] || "cockpit";
const main = () => document.querySelector("main") ?? document.body;

/** What Nexus opened last, and where Dan was before it. */
let opened: { route: string; from: string; /** A part of the screen Dan was already on. */ inside: boolean; fold?: HTMLDetailsElement } | null = null;

/** Goes to an address. The same address again still counts, in case Dan has moved on within that screen. */
function visit(hash: string) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = hash;
}

const headings = () => [...main().querySelectorAll<HTMLElement>("summary, h2, h3")];
const named = (words: string) => {
  const want = plain(words);
  if (want.length < 3) return undefined;
  const all = headings();
  return all.find((e) => plain(e.textContent) === want) ?? all.find((e) => plain(e.textContent).startsWith(`${want} `));
};

function bringIntoView(el: HTMLElement) {
  let inner: HTMLElement = el;
  for (let fold = el.closest("details"); fold; fold = fold.parentElement?.closest("details") ?? null) {
    if (!fold.open && opened && inner === el) opened.fold = fold;
    fold.open = true;
    inner = fold;
  }
  el.scrollIntoView({ block: el.tagName === "SUMMARY" ? "nearest" : "start", behavior: "instant" });
}

/** The panel may still be loading, so it is looked for until it is there. */
function showPanel(panel: string, tries = 40) {
  const el = named(panel);
  if (el) return bringIntoView(el);
  const route = routeOf(location.hash);
  if (tries) setTimeout(() => { if (routeOf(location.hash) === route) showPanel(panel, tries - 1); }, 100);
}

/** Something on the current screen by its name: a heading, a fold-out, a tab or a link to another screen. */
export function onScreen(words: string): Place | null {
  if (typeof document === "undefined") return null;
  const el = named(words);
  if (el) return { name: "", hash: location.hash, panel: el.textContent! };
  const want = plain(words);
  const link = [...main().querySelectorAll<HTMLAnchorElement>('a[href^="#/"]')].find((a) => plain(a.textContent) === want || plain(a.querySelector("strong")?.textContent) === want);
  return link ? { name: "", hash: link.hash } : null;
}

/** Closes a window over the page the way Escape does, so one with unsaved work can still refuse. */
function closeWindow(): boolean {
  const top = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]:not(.nx)")].at(-1);
  if (!top) return false;
  if (top.dispatchEvent(new Event("cancel", { cancelable: true }))) top.close();
  return true;
}

const CLOSED = "Closed, sir.";
const NOT_OPEN = "That isn't open, sir.";

/** Back to where Dan was before Nexus opened this screen, else one level up. */
function leave(): string {
  const { hash } = location, route = routeOf(hash);
  const from = opened?.route === route && routeOf(opened.from) !== route ? opened.from : null;
  const inside = opened?.route === route && opened.inside;
  opened = null;
  const top = { academy: "#/academy?view=overview", athlete: "#/athlete?tab=stretches" }[route];
  if (from) visit(from);
  else if (inside && top) visit(top);
  else if (hash.includes("&")) visit(hash.split("&")[0]!);
  else if (hash.includes("?") && !/[?&](?:start|tab=(?:stretches|quests|overview|activities))/.test(hash)) visit(`#/${route}`);
  else if (route !== "cockpit") visit("#/cockpit");
  else return "There's nothing open to close, sir.";
  return CLOSED;
}

function close(place: Place | null): string {
  if (!place) {
    if (closeWindow()) return CLOSED;
    const fold = opened?.fold;
    if (fold?.isConnected && fold.open) {
      fold.open = false;
      delete opened!.fold;
      return CLOSED;
    }
    return leave();
  }
  const fold = place.panel ? named(place.panel)?.closest("details") : null;
  if (fold?.open) {
    fold.open = false;
    return CLOSED;
  }
  if (routeOf(location.hash) !== routeOf(place.hash)) return NOT_OPEN;
  closeWindow();
  return leave();
}

/** Makes the move, and gives the line to say when the move itself decides it. */
export function travel(move: Move): string | null {
  switch (move.go) {
    case "open": {
      const { place } = move;
      closeWindow();
      const from = location.hash || "#/cockpit";
      const stay = place.hash === from;
      if (!stay || !opened) opened = { route: routeOf(place.hash), from, inside: routeOf(from) === routeOf(place.hash) };
      if (!stay || !place.panel) visit(place.hash);
      if (place.panel) showPanel(place.panel);
      return null;
    }
    case "close": return close(move.place);
    case "home":
      while (closeWindow()) if (document.querySelector("dialog[open]:not(.nx)")) break;
      opened = null;
      visit("#/cockpit");
      return null;
    case "back": {
      const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
      if (nav?.canGoBack === false) return "There's nothing to go back to, sir.";
      opened = null;
      history.back();
      return null;
    }
  }
}
