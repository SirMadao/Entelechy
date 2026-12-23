/** Nexus's paid voice (D-091), shared by the app and the Worker. */

/** "Jarvis" in ElevenLabs' Voice Library: Dan's pick, a voice its uploader made of themselves. */
export const PAID_VOICE = { id: "wDsJlOXPqcvIUKdLXjDs", name: "Jarvis" };
/** ElevenLabs' cheapest and quickest model. */
export const PAID_MODEL = "eleven_flash_v2_5";
/** The longest line spoken in one go. Anything longer uses the device's own voice. */
export const MAX_LINE = 1000;

export interface Credits { used: number; limit: number; resetsAt: number | null }
export interface VoiceStatus { configured: boolean; credits: Credits | null }

/** What is left of the month's credits, for Settings. */
export function creditsLeft({ used, limit, resetsAt }: Credits): string {
  const left = Math.max(0, limit - used);
  const percent = limit ? Math.floor((left / limit) * 100) : 0;
  const until = resetsAt ? ` until ${new Date(resetsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" })}` : "";
  return `${left.toLocaleString("en-GB")} of ${limit.toLocaleString("en-GB")} voice credits left (${percent}%)${until}`;
}
