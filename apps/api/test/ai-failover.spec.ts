import { describe, expect, it } from 'vitest';
import { buildProviderOrder } from '../src/modules/ai/providers/failover.utils';

describe('AI provider failover', () => {
  it('orders preferred first, then DB priority, then defaults', () => {
    const order = buildProviderOrder('claude', 'openai', [
      { code: 'gemini', priority: 10, enabled: true },
      { code: 'openai', priority: 20, enabled: true },
    ]);
    expect(order[0]).toBe('claude');
    expect(order).toContain('gemini');
    expect(order.indexOf('gemini')).toBeLessThan(order.indexOf('openai'));
    expect(order[order.length - 1]).toBe('stub');
  });

  it('includes gemini in the fallback chain after default provider', () => {
    const order = buildProviderOrder(undefined, 'openai', []);
    expect(order).toEqual(['openai', 'gemini', 'stub']);
  });

  it('deduplicates providers', () => {
    const order = buildProviderOrder('openai', 'openai', [
      { code: 'openai', priority: 1, enabled: true },
    ]);
    expect(order.filter((c) => c === 'openai').length).toBe(1);
  });
});
