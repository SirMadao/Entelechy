/**
 * Turns a recorded talk into timed words with ElevenLabs' Scribe (D-092).
 *
 * The recording is passed on and never stored here. Scribe is told to keep
 * fillers and false starts, which most transcribers tidy away. It shares the
 * month's credits with Nexus's voice (D-091), so some are always left for that.
 */
import { KEEP_FOR_VOICE, MAX_AUDIO_BYTES, MAX_TALK_FEEDBACK_S, mostCredits, type Word } from "../../shared/src/speaking";
import { NexusError } from "./nexus";
import { API, creditRow, passed, refreshCredits, refusal, type VoiceEnv } from "./voice";

const MODEL = "scribe_v2";
/** A ten-minute recording can take a while. */
const TIMEOUT_MS = 180_000;
const TYPES = /^(?:audio\/[\w.+-]+|video\/(?:mp4|webm|quicktime))$/;
const FAILED = "ElevenLabs couldn't turn that into text just now.";

export async function transcribe(env: VoiceEnv, request: Request, now: number, f: typeof fetch, later: (work: Promise<unknown>) => void): Promise<{ words: Word[] }> {
  if (!env.ELEVENLABS_API_KEY) throw new NexusError("The ElevenLabs key is not set up on the server.", 503);
  const type = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!TYPES.test(type)) throw new NexusError("That is not a recording.", 400);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES) throw new NexusError("That recording is too big.", 413);
  const audio = await request.arrayBuffer();
  if (!audio.byteLength) throw new NexusError("That recording is empty.", 400);
  if (audio.byteLength > MAX_AUDIO_BYTES) throw new NexusError("That recording is too big.", 413);

  // The device says how long it is; without that it is counted as the longest allowed.
  const said = Number(new URL(request.url).searchParams.get("seconds"));
  const most = mostCredits(said > 0 && said <= MAX_TALK_FEEDBACK_S ? said : MAX_TALK_FEEDBACK_S);
  await refreshCredits(env, now, f);
  const row = await creditRow(env.DB);
  const known = row && !passed(row, now) ? row : null;
  if (known && known.credit_limit - known.used - most < KEEP_FOR_VOICE) throw new NexusError("This talk could use credits that are being kept for Nexus's voice this month.", 402, { resetsAt: known.resets_at });

  const form = new FormData();
  form.set("model_id", MODEL);
  form.set("language_code", "en");
  form.set("no_verbatim", "false");
  form.set("tag_audio_events", "false");
  form.set("timestamps_granularity", "word");
  form.set("file", new Blob([audio], { type }), "talk");
  let data: { words?: unknown };
  try {
    // One try only: a second could be paid for twice.
    const res = await f(`${API}/speech-to-text`, { method: "POST", headers: { "xi-api-key": env.ELEVENLABS_API_KEY }, body: form, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw await refusal(res, known?.resets_at ?? null, "Speech to Text", FAILED);
    data = (await res.json()) as typeof data;
  } catch (err) {
    if (err instanceof NexusError) throw err;
    throw new NexusError("ElevenLabs couldn't be reached.", 502);
  }
  later(refreshCredits(env, now, f));
  const words = (Array.isArray(data.words) ? data.words : []).flatMap((w: { text?: unknown; type?: unknown; start?: unknown; end?: unknown } | null): Word[] => {
    const text = typeof w?.text === "string" ? w.text.trim() : "";
    return text && w?.type === "word" && typeof w.start === "number" && typeof w.end === "number" ? [[text.slice(0, 80), w.start, Math.max(w.start, w.end)]] : [];
  });
  return { words };
}
