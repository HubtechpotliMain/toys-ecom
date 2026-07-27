import type { AiProviderCode } from '../gateway/gateway.types';

export function buildProviderOrder(
  preferred: AiProviderCode | undefined,
  defaultProvider: AiProviderCode,
  dbProviders: Array<{ code: string; priority: number; enabled: boolean }>,
): AiProviderCode[] {
  const order: AiProviderCode[] = [];
  const seen = new Set<string>();

  const push = (code: string | undefined) => {
    if (!code || seen.has(code)) return;
    seen.add(code);
    order.push(code as AiProviderCode);
  };

  push(preferred);
  for (const row of [...dbProviders].sort((a, b) => a.priority - b.priority)) {
    if (row.enabled) push(row.code);
  }
  push(defaultProvider);
  push('openai');
  push('gemini');
  push('stub');

  return order;
}
