/**
 * Nexus's language layer on the server (R5, D-057).
 *
 * The Anthropic API key is a Worker secret and never reaches a device. Every
 * request is held against Dan's £2 monthly cap before it is sent, using the
 * most it could cost, and settled with what it really cost afterwards. When
 * the cap would be passed the request is refused and the app falls back to
 * Nexus Core. Dan's prepaid Anthropic balance, with auto-reload off, is the
 * final stop if anything here were wrong.
 *
 * Only five kinds of request exist, and each checks its input's shape:
 * a command (what Dan said plus the allowlisted context), a weekly summary
 * (numbers and names), a paper mapping (a public exam paper), a schedule
 * photo Dan chose to send (D-067), and the transcript of a talk he asked for
 * feedback on (D-092). The last two are passed on and never stored here.
 */
import Anthropic from "@anthropic-ai/sdk";
import { newId } from "../../shared/src/ids";
import { dayKey } from "../../shared/src/day";
import { subject } from "../../shared/src/academy/subjects";
import { checkContext, checkHistory, renderCalendar, renderContext, type CalendarItem } from "../../shared/src/nexus/context";
import { capMicroUsd, costMicroUsd, NEXUS_MODEL, NEXUS_MODEL_NAME, NEXUS_PROVIDER, pence, spendMonth, worstCaseMicroUsd } from "../../shared/src/nexus/cost";
import { MAPPING_SYSTEM, MAPPING_TOOL, MAX_PAPER_TEXT, MAX_PDF_BYTES, topicListFor } from "../../shared/src/nexus/mapping";
import { checkActivityNames, MAX_PHOTO_BYTES, SCHEDULE_SYSTEM, SCHEDULE_TOOL } from "../../shared/src/nexus/schedule";
import { checkWeekFacts } from "../../shared/src/nexus/summary";
import { askText, checkAsk, FEEDBACK_SYSTEM, FEEDBACK_TOOL } from "../../shared/src/speaking";
import { NEXUS_SYSTEM, NEXUS_TOOL_NAMES, NEXUS_TOOLS } from "../../shared/src/nexus/tools";

export interface NexusEnv {
  DB: D1Database;
  /** Worker secret set by Dan: his Anthropic API key (D-022). */
  ANTHROPIC_API_KEY?: string;
}

export class NexusError extends Error {
  constructor(message: string, readonly status: number, readonly extra: Record<string, unknown> = {}) {
    super(message);
  }
}

const HOLD_TTL_MS = 10 * 60_000;
export const MAX_SAID = 1000;
/** A paper over this many input tokens is refused: about 17p at Sonnet 5.5's price, and larger ones are usually cover pages. */
const MAX_INPUT_TOKENS = 100_000;

export const source = { provider: NEXUS_PROVIDER, model: NEXUS_MODEL_NAME };

/* ---------- spending ---------- */

export async function spending(db: D1Database, now: number) {
  const month = spendMonth(dayKey(now));
  const row = await db.prepare("SELECT spent, requests FROM nexus_spend WHERE month = ?").bind(month).first<{ spent: number; requests: number }>();
  const spent = row?.spent ?? 0;
  return { month, spentMicroUsd: spent, requests: row?.requests ?? 0, spentPence: pence(spent), capPence: pence(capMicroUsd()), capMicroUsd: capMicroUsd() };
}

/** Holds `micro` against the cap. False if spent + live holds + micro would pass it. One statement, so it is atomic. */
async function hold(db: D1Database, id: string, month: string, micro: number, now: number): Promise<boolean> {
  await db.prepare("INSERT OR IGNORE INTO nexus_spend (month, spent, requests) VALUES (?, 0, 0)").bind(month).run();
  const r = await db
    .prepare(
      `INSERT INTO nexus_holds (id, month, micro, at)
       SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT spent FROM nexus_spend WHERE month = ?2)
           + (SELECT COALESCE(SUM(micro), 0) FROM nexus_holds WHERE month = ?2 AND at > ?5)
           + ?3 <= ?6`,
    )
    .bind(id, month, micro, now, now - HOLD_TTL_MS, capMicroUsd())
    .run();
  return (r.meta.changes ?? 0) === 1;
}

async function settle(db: D1Database, id: string, month: string, actual: number | null) {
  const stmts = [db.prepare("DELETE FROM nexus_holds WHERE id = ?").bind(id)];
  if (actual !== null) stmts.push(db.prepare("UPDATE nexus_spend SET spent = spent + ?, requests = requests + 1 WHERE month = ?").bind(actual, month));
  await db.batch(stmts);
}

/* ---------- calling the model ---------- */

function client(env: NexusEnv, f: typeof fetch): Anthropic {
  if (!env.ANTHROPIC_API_KEY) throw new NexusError("Nexus's language layer is not set up on the server", 503);
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, fetch: f, maxRetries: 1, timeout: 60_000 });
}

/** A generous estimate of a prompt's tokens from its length (about 3 characters a token, plus the tools and the extra for caching them). */
const estimate = (...texts: string[]) => Math.ceil(texts.reduce((n, t) => n + t.length, 0) / 3) + 3900;

/** Anthropic's errors in words Dan can act on. */
function plain(err: unknown): unknown {
  if (err instanceof Anthropic.AuthenticationError) return new NexusError("The Anthropic API key was refused; check the ANTHROPIC_API_KEY secret", 502);
  if (err instanceof Anthropic.RateLimitError) return new NexusError("Anthropic is busy; try again in a minute", 503);
  if (err instanceof Anthropic.APIError) return new NexusError(`Anthropic error ${err.status ?? ""}`.trim(), 502);
  return err;
}

/** Hears the reply as it is written, so it can be spoken before the tool calls are finished. */
export interface Live { text(delta: string): void; textEnd(): void }

async function run(env: NexusEnv, now: number, f: typeof fetch, params: Anthropic.MessageCreateParamsNonStreaming, inputTokens: number, live?: Live, options?: Anthropic.RequestOptions) {
  const api = client(env, f);
  const month = spendMonth(dayKey(now));
  const id = newId(now);
  const most = worstCaseMicroUsd(inputTokens, params.max_tokens);
  if (!(await hold(env.DB, id, month, most, now))) {
    const s = await spending(env.DB, now);
    throw new NexusError("Nexus has reached this month's £2 limit", 402, { spentPence: s.spentPence, capPence: s.capPence });
  }
  let actual: number | null = null;
  let begun = false;
  try {
    const message = live
      ? await api.messages.stream(params)
        .on("text", (delta) => { begun = true; live.text(delta); })
        .on("contentBlock", (b) => { if (b.type === "text") live.textEnd(); })
        .finalMessage()
      : await api.messages.create(params, options);
    actual = costMicroUsd(message.usage);
    return { message, costMicroUsd: actual };
  } catch (err) {
    // A reply cut off part-way is still billed, but the bill never arrives: count the most it could be.
    if (begun) actual = most;
    throw plain(err);
  } finally {
    await settle(env.DB, id, month, actual);
  }
}

const textOf = (m: Anthropic.Message) =>
  m.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join(" ").replace(/\s+/g, " ").trim();
const toolsOf = (m: Anthropic.Message, allowed: readonly string[]) =>
  m.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && allowed.includes(b.name)).map((b) => ({ name: b.name, input: b.input }));

async function result(env: NexusEnv, now: number, extra: Record<string, unknown>, cost: number) {
  const s = await spending(env.DB, now);
  return { ...extra, source, costPence: pence(cost), spentPence: s.spentPence, capPence: s.capPence };
}

/* ---------- the five requests ---------- */

/** Reads Dan's Google events for the next few days; null when Google is not connected. */
export type CalendarReader = () => Promise<readonly CalendarItem[] | null>;

/** What Dan said, with the allowlisted context and his Google events: a reply and proposed tool calls. */
export async function command(env: NexusEnv, input: unknown, now: number, f: typeof fetch, calendar: CalendarReader = async () => null, live?: Live) {
  const b = (input ?? {}) as { said?: unknown; context?: unknown; history?: unknown };
  const said = typeof b.said === "string" ? b.said.trim() : "";
  if (!said || said.length > MAX_SAID) throw new NexusError("say something shorter", 400);
  const context = checkContext(b.context);
  if (!context) throw new NexusError("context refused", 400);
  const history = checkHistory(b.history);
  if (!history) throw new NexusError("history refused", 400);
  const events = await calendar().catch(() => "failed" as const);
  const facts = `Context:\n${renderContext(context)}\n${renderCalendar(events, now)}`;
  const { message, costMicroUsd: cost } = await run(env, now, f, {
    model: NEXUS_MODEL,
    max_tokens: 2000,
    output_config: { effort: "low" },
    // No thinking before the reply: Dan is waiting to hear it, and these are short, well-specified asks (D-066).
    thinking: { type: "between_tools" },
    // The tools and instructions never change, so they are cached; what changes every time comes after.
    system: [
      { type: "text", text: NEXUS_SYSTEM, cache_control: { type: "ephemeral" } },
      { type: "text", text: facts },
    ],
    tools: NEXUS_TOOLS as unknown as Anthropic.Tool[],
    messages: [
      ...history.flatMap((t) => [{ role: "user" as const, content: t.said }, { role: "assistant" as const, content: t.reply }]),
      { role: "user", content: said },
    ],
  }, estimate(NEXUS_SYSTEM, facts, said, ...history.flatMap((t) => [t.said, t.reply])), live);
  if (message.stop_reason === "refusal") return result(env, now, { reply: "I'm afraid that one is outside what I can help with, sir.", tools: [] }, cost);
  return result(env, now, { reply: textOf(message), tools: toolsOf(message, NEXUS_TOOL_NAMES) }, cost);
}

/**
 * The same as `command`, sent as it is written: one JSON object a line.
 * `{text}` is the next piece of the reply, `{textEnd}` says the words are
 * finished (tool calls may still be coming), then `{done}` carries exactly
 * what `command` returns, or `{error, status}` says why not.
 */
export function commandStream(env: NexusEnv, input: unknown, now: number, f: typeof fetch, calendar: CalendarReader, later: (work: Promise<unknown>) => void): Response {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  // If Dan closes Nexus mid-reply the writes fail, but the request still finishes and is counted.
  const line = (o: unknown) => void writer.write(encoder.encode(`${JSON.stringify(o)}\n`)).catch(() => undefined);
  const work = command(env, input, now, f, calendar, { text: (text) => line({ text }), textEnd: () => line({ textEnd: true }) })
    .then((done) => line({ done }), (err: unknown) => {
      if (!(err instanceof NexusError)) console.error(err);
      line(err instanceof NexusError ? { error: err.message, status: err.status, ...err.extra } : { error: "server error", status: 500 });
    })
    .then(() => writer.close().catch(() => undefined));
  later(work);
  return new Response(readable, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}

/** The week's figures written up in Nexus's voice. */
export async function summary(env: NexusEnv, input: unknown, now: number, f: typeof fetch) {
  const facts = checkWeekFacts((input as { facts?: unknown } | null)?.facts);
  if (!facts) throw new NexusError("figures refused", 400);
  const prompt = `Write Dan's weekly review from these figures in three to five short sentences, in your usual manner, greeting him as Daniel. Mention one thing that went well and, if there is one, one topic or habit worth a look next week. No guilt, no streak talk, no lists.\n\n${JSON.stringify(facts)}`;
  const { message, costMicroUsd: cost } = await run(env, now, f, {
    model: NEXUS_MODEL,
    max_tokens: 1500,
    output_config: { effort: "low" },
    system: NEXUS_SYSTEM,
    messages: [{ role: "user", content: prompt }],
  }, estimate(NEXUS_SYSTEM, prompt));
  return result(env, now, { text: message.stop_reason === "refusal" ? "" : textOf(message) }, cost);
}

/** A draft topic mapping for a new paper, from its text or its PDF (D-027). */
export async function mapping(env: NexusEnv, input: unknown, now: number, f: typeof fetch) {
  const b = (input ?? {}) as { subject?: unknown; component?: unknown; paperText?: unknown; pdfBase64?: unknown };
  const spec = subject(String(b.subject ?? ""));
  const component = String(b.component ?? "");
  if (!spec || !spec.components[component]) throw new NexusError("unknown paper", 400);
  const text = typeof b.paperText === "string" ? b.paperText.trim() : "";
  const pdf = typeof b.pdfBase64 === "string" ? b.pdfBase64 : "";
  if (!text === !pdf) throw new NexusError("send the paper's text or its PDF", 400);
  if (text.length > MAX_PAPER_TEXT) throw new NexusError("that paper is too long; paste one paper at a time", 413);
  if (pdf && (pdf.length * 3) / 4 > MAX_PDF_BYTES) throw new NexusError("that PDF is too big; try the question paper only", 413);

  const list = topicListFor(spec, component);
  const content: Anthropic.ContentBlockParam[] = [
    ...(pdf ? [{ type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: pdf } }] : []),
    { type: "text", text: `${spec.fullName}, paper ${component} (${spec.components[component]!.name}).\n\nTopic list:\n${list}${text ? `\n\nThe paper:\n${text}` : ""}` },
  ];
  const base = { model: NEXUS_MODEL, system: MAPPING_SYSTEM, tools: [MAPPING_TOOL as unknown as Anthropic.Tool], messages: [{ role: "user" as const, content }] };

  // Counting tokens is free; it keeps each paper under the price step (R5).
  const counted = (await client(env, f).messages.countTokens(base)).input_tokens;
  if (counted > MAX_INPUT_TOKENS) throw new NexusError("that paper is too big to draft in one go; try the question paper without the cover pages", 413);
  const { message, costMicroUsd: cost } = await run(env, now, f, { ...base, max_tokens: 8000, output_config: { effort: "medium" } }, counted);
  const call = toolsOf(message, [MAPPING_TOOL.name])[0];
  return result(env, now, { mapping: call?.input ?? null }, cost);
}

/** The entries in a photo of a schedule (D-067). Only the photo, today's date and Chronos's activity names are sent. */
export async function schedule(env: NexusEnv, input: unknown, now: number, f: typeof fetch) {
  const b = (input ?? {}) as { photoBase64?: unknown; activities?: unknown };
  const photo = typeof b.photoBase64 === "string" ? b.photoBase64 : "";
  // The app always sends a JPEG it has redrawn itself: "/9j/" is how one starts in base64.
  if (!photo.startsWith("/9j/")) throw new NexusError("send the photo as a JPEG", 400);
  if ((photo.length * 3) / 4 > MAX_PHOTO_BYTES) throw new NexusError("that photo is too big", 413);
  const names = checkActivityNames(b.activities);
  if (!names) throw new NexusError("activities refused", 400);
  const today = dayKey(now);
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "long" }).format(now);
  const base = {
    model: NEXUS_MODEL,
    system: SCHEDULE_SYSTEM,
    tools: [SCHEDULE_TOOL as unknown as Anthropic.Tool],
    messages: [{
      role: "user" as const,
      content: [
        { type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: photo } },
        { type: "text" as const, text: `Today is ${weekday} ${today}.\nActivity names: ${names.join("; ") || "none"}` },
      ],
    }],
  };
  // A photo's length says nothing about its tokens, so they are counted (free) before the hold.
  const counted = (await client(env, f).messages.countTokens(base).catch((err: unknown) => { throw plain(err); })).input_tokens;
  const { message, costMicroUsd: cost } = await run(env, now, f, { ...base, max_tokens: 12_000, output_config: { effort: "medium" } }, counted, undefined,
    // A full planner page takes a while to write out, and a second try would be paid for twice.
    { timeout: 180_000, maxRetries: 0 });
  // Cut off part-way: a partial timetable would look complete, so none of it is used.
  if (message.stop_reason === "max_tokens") throw new NexusError("there was too much in that photo to read in one go; try half of it at a time", 422);
  const call = toolsOf(message, [SCHEDULE_TOOL.name])[0];
  return result(env, now, { schedule: call?.input ?? null }, cost);
}

/** What went well and what to improve in a talk (D-092). Only its title, words and Dan's last goal are sent. */
export async function talkFeedback(env: NexusEnv, input: unknown, now: number, f: typeof fetch) {
  const ask = checkAsk(input);
  if (!ask) throw new NexusError("transcript refused", 400);
  const text = askText(ask);
  const { message, costMicroUsd: cost } = await run(env, now, f, {
    model: NEXUS_MODEL,
    max_tokens: 4000,
    output_config: { effort: "medium" },
    system: FEEDBACK_SYSTEM,
    tools: [FEEDBACK_TOOL as unknown as Anthropic.Tool],
    messages: [{ role: "user", content: text }],
  }, estimate(FEEDBACK_SYSTEM, text));
  if (message.stop_reason === "max_tokens") throw new NexusError("the feedback was cut short; try again", 502);
  return result(env, now, { feedback: toolsOf(message, [FEEDBACK_TOOL.name])[0]?.input ?? null }, cost);
}

export async function nexusStatus(env: NexusEnv, now: number) {
  const s = await spending(env.DB, now);
  return { configured: !!env.ANTHROPIC_API_KEY, source, month: s.month, spentPence: s.spentPence, capPence: s.capPence, requests: s.requests };
}
