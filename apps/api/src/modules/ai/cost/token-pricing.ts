/** Approximate USD per 1M tokens — used for cost estimates only. */
const PRICE_PER_1M: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  // From OpenAI's models page (fetched Oct 2026); verify against your invoice.
  'gpt-6.1-terra': { input: 1, output: 5 },
  'gpt-6-luna': { input: 0.1, output: 0.5 },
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

export function estimateTokenCost(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const rates = PRICE_PER_1M[model] ?? PRICE_PER_1M['gemini-3.6-flash']!;
  return (promptTokens / 1_000_000) * rates.input + (completionTokens / 1_000_000) * rates.output;
}
