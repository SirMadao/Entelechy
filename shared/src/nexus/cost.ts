/**
 * What Nexus's language layer costs, and the £2 monthly cap (D-021, D-057).
 *
 * Money is counted in millionths of a US dollar ("micro-dollars"), because
 * Anthropic bills in dollars per million tokens and whole numbers add up
 * exactly. Pounds are worked out with a deliberately pessimistic exchange
 * rate, so the cap is reached a little early rather than late.
 */

/** The model the language layer uses: small and cheap, as D-017 allows and R5 recommends. */
export const NEXUS_MODEL = "claude-haiku-5-5";
export const NEXUS_MODEL_NAME = "Claude Haiku 5.5";
export const NEXUS_PROVIDER = "Anthropic";

/**
 * Claude Haiku 5.5's price per million tokens, checked on 17 December 2026.
 * Above 100,000 input tokens in one request every rate is five times higher.
 */
export const PRICE = { input: 0.1, output: 0.5, longPromptTokens: 100_000, longPromptFactor: 5 } as const;

/** Pounds per dollar used for the cap. The real rate is lower (about 0.75–0.8), so this overstates spending. */
export const GBP_PER_USD = 0.85;
/** Dan's monthly cap in pence (D-021). */
export const CAP_PENCE = 200;

export interface Usage {
  input_tokens: number;
  output_tokens: number;
}

/** Cost of one request in micro-dollars, rounded up. */
export function costMicroUsd(u: Usage): number {
  const factor = u.input_tokens > PRICE.longPromptTokens ? PRICE.longPromptFactor : 1;
  // $X per million tokens is X micro-dollars per token.
  return Math.ceil((u.input_tokens * PRICE.input + u.output_tokens * PRICE.output) * factor);
}

/** The cap in micro-dollars. */
export const capMicroUsd = (pence = CAP_PENCE) => Math.floor(((pence / 100) / GBP_PER_USD) * 1_000_000);

/** Micro-dollars as pence (rounded up), for showing Dan what he has spent. */
export const pence = (microUsd: number) => Math.ceil((microUsd / 1_000_000) * GBP_PER_USD * 100);

/**
 * The most one request could cost, held against the cap before it is sent so
 * two devices asking at once cannot overshoot. `inputTokens` is a generous
 * estimate of the prompt; `maxTokens` is the request's output limit.
 */
export function worstCaseMicroUsd(inputTokens: number, maxTokens: number): number {
  return costMicroUsd({ input_tokens: inputTokens, output_tokens: maxTokens });
}

/** "2026-12": the month spending is counted in (London). */
export function spendMonth(day: string): string {
  return day.slice(0, 7);
}
