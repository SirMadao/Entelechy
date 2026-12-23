/**
 * Nexus's paid voice (D-091): turns one line into speech with ElevenLabs.
 *
 * The API key is a Worker secret and never reaches a device. Only the words
 * to be spoken are sent. Lines are kept once paid for, and nothing is sent
 * when the month's credits have run out: the app then uses its free voice.
 */
import { MAX_LINE, PAID_MODEL, PAID_VOICE, type Credits, type VoiceStatus } from "../../shared/src/nexus/voice";
import { NexusError } from "./nexus";

export interface VoiceEnv {
  DB: D1Database;
  /** Worker secret set by Dan: his ElevenLabs API key (D-091). */
  ELEVENLABS_API_KEY?: string;
}
type Later = (work: Promise<unknown>) => void;

export const API = "https://api.elevenlabs.io/v1";
const TIMEOUT_MS = 10_000;
const CREDITS_FRESH_MS = 10 * 60_000;
/** Kept lines: at most about 40 MB, and none unused for two months. */
const MAX_KEPT = 40_000_000;
const KEEP_MS = 60 * 86_400_000;

/* ---------- credits ---------- */

interface CreditRow { used: number; credit_limit: number; resets_at: number | null; checked_at: number }
export const creditRow = (db: D1Database) => db.prepare("SELECT used, credit_limit, resets_at, checked_at FROM voice_credits WHERE id = 1").first<CreditRow>();

/** Asks ElevenLabs what is left. The key may not be allowed to say, and then nothing changes. */
export async function refreshCredits(env: VoiceEnv, now: number, f: typeof fetch): Promise<void> {
  try {
    const res = await f(`${API}/user/subscription`, { headers: { "xi-api-key": env.ELEVENLABS_API_KEY! }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return;
    const s = (await res.json()) as { character_count?: unknown; character_limit?: unknown; next_character_count_reset_unix?: unknown };
    if (typeof s.character_count !== "number" || typeof s.character_limit !== "number") return;
    const resets = typeof s.next_character_count_reset_unix === "number" ? s.next_character_count_reset_unix * 1000 : null;
    await env.DB.prepare(
      `INSERT INTO voice_credits (id, used, credit_limit, resets_at, checked_at) VALUES (1, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET used = excluded.used, credit_limit = excluded.credit_limit, resets_at = excluded.resets_at, checked_at = excluded.checked_at`,
    ).bind(s.character_count, s.character_limit, resets, now).run();
  } catch { /* offline or slow: the last count stands */ }
}

export const passed = (row: CreditRow, now: number) => row.resets_at !== null && now >= row.resets_at;

export async function voiceStatus(env: VoiceEnv, now: number, f: typeof fetch): Promise<VoiceStatus> {
  if (!env.ELEVENLABS_API_KEY) return { configured: false, credits: null };
  await refreshCredits(env, now, f);
  const row = await creditRow(env.DB);
  const credits: Credits | null = row && !passed(row, now) ? { used: row.used, limit: row.credit_limit, resetsAt: row.resets_at } : null;
  return { configured: true, credits };
}

/* ---------- speaking ---------- */

async function lineId(text: string): Promise<string> {
  const bytes = new TextEncoder().encode([PAID_VOICE.id, PAID_MODEL, text].join("\n"));
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function keepLine(db: D1Database, id: string, bytes: Uint8Array, now: number): Promise<void> {
  const audio = toBase64(bytes);
  await db.batch([
    db.prepare("INSERT INTO voice_lines (id, audio, size, used_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET used_at = excluded.used_at").bind(id, audio, audio.length, now),
    db.prepare("DELETE FROM voice_lines WHERE used_at < ?").bind(now - KEEP_MS),
    db.prepare("DELETE FROM voice_lines WHERE id IN (SELECT id FROM (SELECT id, SUM(size) OVER (ORDER BY used_at DESC, id) AS total FROM voice_lines) WHERE total > ?)").bind(MAX_KEPT),
  ]);
}

const outOfCredits = (resetsAt: number | null) => new NexusError("This month's voice credits have run out.", 402, { resetsAt });

/** ElevenLabs' refusal, in words for Settings. Its own message is not passed on. */
export async function refusal(res: Response, resetsAt: number | null, needs = "Text to Speech", failed = "ElevenLabs couldn't speak just now."): Promise<NexusError> {
  const detail = ((await res.json().catch(() => null)) as { detail?: { code?: unknown; status?: unknown } } | null)?.detail;
  const code = `${String(detail?.code ?? "")} ${String(detail?.status ?? "")}`;
  if (res.status === 402 || /quota_exceeded|insufficient_credits/.test(code)) return outOfCredits(resetsAt);
  if (res.status === 404 || /voice_not_found/.test(code)) return new NexusError(`Add the "${PAID_VOICE.name}" voice to My Voices in ElevenLabs.`, 503);
  if (/permission/.test(code)) return new NexusError(`The ElevenLabs key isn't allowed to do this. It needs ${needs}.`, 503);
  if (/subscription_required|voice_access_denied/.test(code)) return new NexusError("This ElevenLabs plan can't use that voice.", 503);
  if (res.status === 401 || res.status === 403) return new NexusError("ElevenLabs refused the key.", 503);
  return new NexusError(failed, 502);
}

/** One spoken line as MP3. */
export async function speakLine(env: VoiceEnv, input: unknown, now: number, f: typeof fetch, later: Later): Promise<Uint8Array> {
  if (!env.ELEVENLABS_API_KEY) throw new NexusError("The ElevenLabs key is not set up on the server.", 503);
  const said = (input as { text?: unknown } | null)?.text;
  const text = typeof said === "string" ? said.replace(/\s+/g, " ").trim() : "";
  if (!text || text.length > MAX_LINE) throw new NexusError("bad line", 400);

  const id = await lineId(text);
  const [kept, row] = await Promise.all([env.DB.prepare("SELECT audio FROM voice_lines WHERE id = ?").bind(id).first<{ audio: string }>(), creditRow(env.DB)]);
  if (kept) {
    later(env.DB.prepare("UPDATE voice_lines SET used_at = ? WHERE id = ?").bind(now, id).run());
    return fromBase64(kept.audio);
  }
  if (row && row.used >= row.credit_limit && !passed(row, now)) {
    if (now - row.checked_at > CREDITS_FRESH_MS) later(refreshCredits(env, now, f)); // Dan may have added credits
    throw outOfCredits(row.resets_at);
  }

  let res: Response;
  let bytes: Uint8Array;
  try {
    res = await f(`${API}/text-to-speech/${PAID_VOICE.id}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: PAID_MODEL, language_code: "en" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw await refusal(res, row && !passed(row, now) ? row.resets_at : null);
    bytes = new Uint8Array(await res.arrayBuffer());
  } catch (err) {
    if (err instanceof NexusError) throw err;
    throw new NexusError("ElevenLabs couldn't be reached.", 502);
  }
  if (!bytes.length) throw new NexusError("ElevenLabs couldn't speak just now.", 502);

  later(keepLine(env.DB, id, bytes, now));
  if (!row || passed(row, now) || now - row.checked_at > CREDITS_FRESH_MS) later(refreshCredits(env, now, f));
  else {
    // Between checks, count what ElevenLabs says the line cost, or its length (the most this model normally costs).
    const cost = Number(res.headers.get("character-cost") ?? res.headers.get("x-character-count")) || text.length;
    later(env.DB.prepare("UPDATE voice_credits SET used = used + ? WHERE id = 1").bind(cost).run());
  }
  return bytes;
}
