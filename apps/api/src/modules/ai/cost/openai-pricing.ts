/**
 * OpenAI prices in USD per million tokens (developers.openai.com/api/docs/pricing,
 * standard tier, context up to 272K, checked 4 Dec 2026). The Batch API costs
 * 50% of these rates.
 *
 * AI_OPENAI_PRICES (JSON) overrides or adds entries without a deploy of code:
 *   {"gpt-6.2-sol":{"input":2,"cachedInput":0.1,"output":10}}
 *
 * An unknown model is never priced at another model's rate: it returns null,
 * the call is logged at $0 and a warning names the model once.
 */
export interface OpenAiPrice {
  input: number;
  cachedInput: number;
  output: number;
}

export const OPENAI_PRICES: Readonly<Record<string, OpenAiPrice>> = {
  'gpt-6.2-astra': { input: 8, cachedInput: 0.4, output: 40 },
  'gpt-6.2-sol': { input: 2, cachedInput: 0.1, output: 10 },
  'gpt-6.1-terra': { input: 1, cachedInput: 0.05, output: 5 },
  'gpt-6-luna': { input: 0.1, cachedInput: 0.01, output: 0.5 },
  // Legacy ids, for historical logs only. No cached discount assumed (counts high, never low).
  'gpt-4o-mini': { input: 0.15, cachedInput: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, cachedInput: 2.5, output: 10 },
};

export const OPENAI_BATCH_MULTIPLIER = 0.5;

let overrides: Record<string, OpenAiPrice> | null = null;
const warned = new Set<string>();

function isPrice(v: unknown): v is OpenAiPrice {
  const p = v as OpenAiPrice;
  return Boolean(p) && [p.input, p.output].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0);
}

/** Parsed AI_OPENAI_PRICES. Bad JSON or bad entries are ignored with one warning. */
function priceOverrides(raw = process.env.AI_OPENAI_PRICES): Record<string, OpenAiPrice> {
  if (overrides) return overrides;
  overrides = {};
  if (!raw?.trim()) return overrides;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const [model, v] of Object.entries(parsed ?? {})) {
      if (!isPrice(v)) continue;
      overrides[model] = { input: v.input, output: v.output, cachedInput: typeof v.cachedInput === 'number' ? v.cachedInput : v.input };
    }
  } catch {
    console.warn('[openai-pricing] AI_OPENAI_PRICES is not valid JSON; using the built-in prices.');
  }
  return overrides;
}

/** For tests: forget parsed overrides so a new AI_OPENAI_PRICES is read. */
export function resetOpenAiPriceOverrides() {
  overrides = null;
  warned.clear();
}

/** The price for a model id, matching a dated snapshot ("gpt-6.2-sol-2026-…") by its base id. */
export function openAiPriceFor(model: string): OpenAiPrice | null {
  const table = { ...OPENAI_PRICES, ...priceOverrides() };
  const id = model.trim();
  if (table[id]) return table[id]!;
  const base = Object.keys(table)
    .sort((a, b) => b.length - a.length)
    .find((k) => id.startsWith(`${k}-`));
  if (base) return table[base]!;
  if (!warned.has(id)) {
    warned.add(id);
    console.warn(`[openai-pricing] No price for OpenAI model "${id}"; its calls are logged at $0. Add it to AI_OPENAI_PRICES.`);
  }
  return null;
}

export interface OpenAiUsage {
  /** prompt_tokens, including the cached part. */
  inputTokens: number;
  cachedInputTokens: number;
  /** completion_tokens, including reasoning tokens. */
  outputTokens: number;
}

export function openAiCostUsd(model: string, usage: OpenAiUsage, opts?: { batch?: boolean }): number {
  const p = openAiPriceFor(model);
  if (!p) return 0;
  const cached = Math.min(usage.cachedInputTokens, usage.inputTokens);
  const usd = ((usage.inputTokens - cached) * p.input + cached * p.cachedInput + usage.outputTokens * p.output) / 1_000_000;
  return opts?.batch ? usd * OPENAI_BATCH_MULTIPLIER : usd;
}
