/** Rough USD pricing per 1M tokens — used for estimated cost only. */
const PRICE_PER_1M: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
  'gemini-2.5-flash': { input: 0.1, output: 0.4 },
  'claude-sonnet-4-20250514': { input: 3, output: 15 },
  'deepseek-chat': { input: 0.14, output: 0.28 },
  'stub-v1': { input: 0, output: 0 },
};

export function estimateTokenCost(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const rates = PRICE_PER_1M[model] ?? PRICE_PER_1M['gpt-4o-mini']!;
  const cost =
    (promptTokens / 1_000_000) * rates.input + (completionTokens / 1_000_000) * rates.output;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
