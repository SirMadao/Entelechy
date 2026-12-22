/**
 * Practice list (chess and piano, D-022) and Dan's own quotes for Transmission
 * (D-020). Both are kept as records (R10, D-050); what Cockpit shows each day
 * is worked out here, never stored.
 */
import { ACTIVITIES } from "./chronos";
import type { EntRecord } from "./records";
import { dayKey } from "./day";

export const PRACTICE_DOMAINS = ["chess", "piano"] as const;
export type PracticeDomain = (typeof PRACTICE_DOMAINS)[number];
export const MAX_PRACTICE_TITLE = 80;
export const MIN_PRACTICE_MIN = 5;
export const MAX_PRACTICE_MIN = 240;
export const MAX_QUOTE_TEXT = 400;
export const MAX_QUOTE_AUTHOR = 60;

/** One thing to practise: what, and for how long. */
export interface PracticeBody { domain: PracticeDomain; title: string; minutes: number }
export interface PracticeItem extends PracticeBody { id: string; createdAt: number }

/** A quote; `author` is empty for Dan's own words. */
export interface QuoteBody { text: string; author: string }
export interface Quote extends QuoteBody { id: string; createdAt: number }

/** The built-in Chronos/Sanctuary activity for each domain, so focus sessions show when Dan last practised. */
export const PRACTICE_ACTIVITY: Record<PracticeDomain, string> = {
  chess: ACTIVITIES.find((a) => a.name === "Chess")!.id,
  piano: ACTIVITIES.find((a) => a.name === "Piano")!.id,
};

const later = (a: { at: number; id: string }, b: { at: number; id: string }) => a.at > b.at || (a.at === b.at && a.id > b.id);

/** Practice items, oldest first: latest edit wins per field set, a delete hides the item. */
export function foldPractice(records: readonly EntRecord[]): PracticeItem[] {
  const items = new Map<string, { body: PracticeBody; at: number; id: string; createdAt: number }>();
  const deleted = new Set<string>();
  for (const r of records) {
    if (r.kind === "practice.delete") deleted.add(r.ref);
    if (r.kind !== "practice.create" && r.kind !== "practice.edit") continue;
    const prev = items.get(r.ref);
    const next = { body: r.body as PracticeBody, at: r.createdAt, id: r.id };
    const createdAt = Math.min(prev?.createdAt ?? Infinity, r.createdAt);
    if (!prev || later(next, prev)) items.set(r.ref, { ...next, createdAt });
    else prev.createdAt = createdAt;
  }
  return [...items.entries()]
    .filter(([ref]) => !deleted.has(ref))
    .map(([ref, v]) => ({ id: ref, createdAt: v.createdAt, ...v.body }))
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

/** Quotes, oldest first; deleted ones left out. */
export function foldQuotes(records: readonly EntRecord[]): Quote[] {
  const deleted = new Set(records.filter((r) => r.kind === "quote.delete").map((r) => r.ref));
  const out = new Map<string, Quote>();
  for (const r of records) {
    if (r.kind !== "quote.create" || deleted.has(r.ref)) continue;
    const prev = out.get(r.ref);
    if (!prev || r.createdAt < prev.createdAt) out.set(r.ref, { id: r.ref, createdAt: r.createdAt, ...(r.body as QuoteBody) });
  }
  return [...out.values()].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

/** Days since 1 Jan 1970 for a London day "YYYY-MM-DD": the same number on every device. */
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/** Shown by Transmission until Dan has added quotes of his own. Not a record. */
export const PLACEHOLDER_QUOTE: Quote = { id: "placeholder", createdAt: 0, text: "The art of becoming.", author: "Entelechy" };

/**
 * Transmission's quote for a London day: steps through the list one a day, so
 * every device shows the same one. With no quotes yet, the placeholder.
 */
export function quoteOfDay(quotes: readonly Quote[], day: string): Quote {
  if (quotes.length === 0) return PLACEHOLDER_QUOTE;
  return quotes[((dayNumber(day) % quotes.length) + quotes.length) % quotes.length]!;
}

/** A focus session as the practice panel sees it. */
export interface PracticeSession { activityId: string | null; events: readonly { at: number }[]; discarded?: boolean }

export interface PracticeSuggestion {
  domain: PracticeDomain;
  item: PracticeItem;
  /** London day Dan last ran a focus session for this domain, or null if never. */
  lastPractised: string | null;
}

/**
 * Today's practice: one item per domain that has any, the domain practised
 * longest ago first (never practised comes first). Within a domain the items
 * take turns, one a day, so the whole list comes round.
 */
export function practiceToday(items: readonly PracticeItem[], sessions: readonly PracticeSession[], day: string): PracticeSuggestion[] {
  const out: PracticeSuggestion[] = [];
  for (const domain of PRACTICE_DOMAINS) {
    const mine = items.filter((i) => i.domain === domain);
    if (mine.length === 0) continue;
    const starts = sessions
      .filter((s) => !s.discarded && s.activityId === PRACTICE_ACTIVITY[domain] && s.events.length > 0)
      .map((s) => dayKey(s.events[0]!.at))
      .filter((d) => d <= day);
    const lastPractised = starts.length ? starts.reduce((a, b) => (a > b ? a : b)) : null;
    out.push({ domain, item: mine[dayNumber(day) % mine.length]!, lastPractised });
  }
  return out.sort((a, b) => (a.lastPractised ?? "") .localeCompare(b.lastPractised ?? "") || PRACTICE_DOMAINS.indexOf(a.domain) - PRACTICE_DOMAINS.indexOf(b.domain));
}
