/**
 * "Hey Nexus" (D-057). Speech recognition often mishears a made-up name, so a
 * few near-misses count too, and "Yo"/"Yoo Nexus" works as well as "Hey". The words after the wake phrase in the same
 * breath are the command ("hey nexus log 3 sets of push-ups"); if there are
 * none, the next thing Dan says is.
 */
const WAKE = /\b(?:hey|hi|hay|a|ok|okay|yo+|yoh|you)[\s,]+(?:nexus|nexis|nexxus|next us|necks us|lexus|nexa)\b[\s,.:!?]*/i;

export function splitWake(transcript: string): { woke: boolean; command: string } {
  const m = WAKE.exec(transcript);
  if (!m) return { woke: false, command: "" };
  return { woke: true, command: transcript.slice(m.index + m[0].length).trim() };
}

/** How long Nexus waits for the command after a bare "Hey Nexus". */
export const WAKE_WINDOW_MS = 8000;

/**
 * Reads a command handed over in the app's address by an iPhone Shortcut
 * ("Hey Siri, Nexus": Siri listens, then opens Entelechy with what Dan said),
 * e.g. https://…/#/nexus?said=log%203%20sets%20of%20push-ups.
 */
export function saidFromUrl(href: string): string | null {
  const url = new URL(href);
  const fromHash = url.hash.includes("?") ? new URLSearchParams(url.hash.slice(url.hash.indexOf("?") + 1)).get("said") : null;
  const said = (fromHash ?? url.searchParams.get("said") ?? "").trim();
  return said ? said.slice(0, 1000) : null;
}
