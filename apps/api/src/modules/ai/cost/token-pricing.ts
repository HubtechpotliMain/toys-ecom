import { CLAUDE_PRICES } from '../claude/claude-pricing';
import { openAiPriceFor } from './openai-pricing';

/** Approximate USD per 1M tokens — used for cost estimates only. OpenAI rates live in openai-pricing.ts. */
const PRICE_PER_1M: Record<string, { input: number; output: number }> = {
  'gemini-3.6-flash': { input: 0.1, output: 0.4 },
  'gemini-3.5-flash': { input: 0.08, output: 0.3 },
  'gemini-3.5-flash-lite': { input: 0.05, output: 0.2 },
  'gemini-3.1-flash-lite': { input: 0.05, output: 0.2 },
  'gemini-flash-latest': { input: 0.1, output: 0.4 },
  // Legacy IDs kept for historical cost logs only — do not use as defaults.
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
  'gemini-2.5-flash': { input: 0.1, output: 0.4 },
  'stub-v1': { input: 0, output: 0 },
};

/**
 * Claude rates come from claude-pricing.ts, the same table the Claude spend cap
 * uses, so a Claude call routed through the gateway is never priced as Gemini.
 * A dated model id ("claude-opus-5-5-2026…") is matched by its base name.
 */
function claudeRates(model: string): { input: number; output: number } | undefined {
  const base = Object.keys(CLAUDE_PRICES).find((id) => model === id || model.startsWith(`${id}-`));
  return base ? CLAUDE_PRICES[base] : undefined;
}

const warned = new Set<string>();

/**
 * Rates for any model. An unknown Claude id is priced at the MOST expensive
 * configured Claude rate (and logged), so a typo can only over-count spend
 * against the cap, never show it ~40x too low at Gemini prices.
 */
export function ratesFor(model: string): { input: number; output: number } {
  const known = PRICE_PER_1M[model] ?? claudeRates(model);
  if (known) return known;
  // OpenAI: the published table (or AI_OPENAI_PRICES). An unknown OpenAI id is
  // priced at 0 with a warning, never at another model's rate.
  if (/^(gpt-|o[0-9]|chatgpt)/i.test(model)) {
    const p = openAiPriceFor(model);
    return p ? { input: p.input, output: p.output } : { input: 0, output: 0 };
  }
  if (/^claude/i.test(model)) {
    if (!warned.has(model)) {
      warned.add(model);
      console.error(`[token-pricing] No price for Claude model "${model}"; counting it at the highest Claude rate. Add it to claude-pricing.ts.`);
    }
    const all = Object.values(CLAUDE_PRICES);
    return { input: Math.max(...all.map((p) => p.input)), output: Math.max(...all.map((p) => p.output)) };
  }
  if (!warned.has(model)) {
    warned.add(model);
    console.warn(`[token-pricing] No price for model "${model}"; using gemini-3.6-flash rates.`);
  }
  return PRICE_PER_1M['gemini-3.6-flash']!;
}

export function estimateTokenCost(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const rates = ratesFor(model);
  return (promptTokens / 1_000_000) * rates.input + (completionTokens / 1_000_000) * rates.output;
}
