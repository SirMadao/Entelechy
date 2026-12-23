/** Asks the Worker's language layer and hands over the reply sentence by sentence as it is written (D-066). */
import type { ToolCall, Turn } from "../../../shared/src/nexus";

export interface CommandReply {
  reply: string;
  tools: ToolCall[];
  source: { provider: string; model: string };
  costPence: number;
  spentPence: number;
  capPence: number;
}
type Result = { ok: true; data: CommandReply } | { ok: false; status: number; error: string };
type Line = { text?: string; textEnd?: true; done?: CommandReply; error?: string; status?: number };

/** Gathers text and gives back whole sentences. A full stop only ends one when a space follows, so "1.5 kg" stays together. */
export function sentences(onSentence: (s: string) => void): { add(text: string): void; flush(): void } {
  let held = "";
  return {
    add(text) {
      held += text;
      for (let m = /^\s*(.+?[.!?]["'\u2019\u201d)]?)\s+/s.exec(held); m; m = /^\s*(.+?[.!?]["'\u2019\u201d)]?)\s+/s.exec(held)) {
        held = held.slice(m[0].length);
        onSentence(m[1]!);
      }
    },
    flush() {
      const rest = held.trim();
      held = "";
      if (rest) onSentence(rest);
    },
  };
}

export async function askStream(body: { said: string; context: unknown; history?: Turn[] }, onSentence: (s: string) => void = () => undefined): Promise<Result> {
  let res: Response;
  try {
    res = await fetch("/api/nexus/command", {
      method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, stream: true }),
    });
  } catch {
    return { ok: false, status: 0, error: "Offline" };
  }
  // Refusals before the reply starts (not paired, bad request) come as plain JSON.
  if (!res.body || !res.headers.get("content-type")?.includes("ndjson")) {
    const data = (await res.json().catch(() => ({}))) as CommandReply & { error?: string };
    return res.ok ? { ok: true, data } : { ok: false, status: res.status, error: data.error ?? `Nexus request failed (${res.status})` };
  }
  const spoken = sentences(onSentence);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let held = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      held += value;
      const lines = held.split("\n");
      held = lines.pop()!;
      for (const text of lines) {
        const line = JSON.parse(text) as Line;
        if (line.text) spoken.add(line.text);
        if (line.textEnd) spoken.flush();
        if (line.done) return { ok: true, data: line.done };
        if (line.error) return { ok: false, status: line.status ?? 500, error: line.error };
      }
    }
  } catch { /* the connection dropped part-way */ }
  return { ok: false, status: 0, error: "The reply was cut off" };
}
