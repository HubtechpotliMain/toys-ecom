/**
 * Claude API prices in USD per million tokens (Anthropic pricing, checked 3 Nov 2026).
 *
 * Cache writes (5-minute cache) cost 1.25x the input price. The Message Batches
 * API charges 50% of the standard price for every token type.
 *
 * Unknown models are refused rather than priced at another model's rate, so a
 * typo in CLAUDE_*_MODEL can never make the budget guard under-count spend.
 */
export interface ClaudePrice {
  input: number;
  output: number;
  cacheRead: number;
}

export const CLAUDE_PRICES: Readonly<Record<string, ClaudePrice>> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  // Haiku cache-read price not confirmed; assumed at the usual 10% of input.
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01 },
};

export const CACHE_WRITE_MULTIPLIER = 1.25;
export const BATCH_MULTIPLIER = 0.5;

export interface ClaudeUsage {
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
}

export function claudePriceFor(model: string): ClaudePrice {
  const price = CLAUDE_PRICES[model];
  if (!price) {
    throw new Error(`No Claude price is configured for model "${model}"; add it to claude-pricing.ts`);
  }
  return price;
}

export function claudeCostUsd(model: string, usage: ClaudeUsage, opts?: { batch?: boolean }): number {
  const p = claudePriceFor(model);
  const perToken =
    usage.inputTokens * p.input +
    usage.outputTokens * p.output +
    usage.cacheWriteTokens * p.input * CACHE_WRITE_MULTIPLIER +
    usage.cacheReadTokens * p.cacheRead;
  const usd = perToken / 1_000_000;
  return opts?.batch ? usd * BATCH_MULTIPLIER : usd;
}

/** Map the SDK's usage block (fields may be null) to ours. */
export function usageFromSdk(u: {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}): ClaudeUsage {
  return {
    inputTokens: u.input_tokens ?? 0,
    outputTokens: u.output_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
  };
}
