import { describe, expect, it } from 'vitest';
import {
  buildProviderOrder,
  isNonRetryableAiError,
} from '../src/modules/ai/providers/failover.utils';

describe('isNonRetryableAiError', () => {
  it('flags quota, billing and credential failures', () => {
    expect(
      isNonRetryableAiError(new Error('You exceeded your current quota, please check your plan')),
    ).toBe(true);
    expect(isNonRetryableAiError(new Error('Incorrect API key provided'))).toBe(true);
    expect(isNonRetryableAiError(new Error('PERMISSION_DENIED'))).toBe(true);
  });

  it('keeps transient overload errors retryable', () => {
    expect(
      isNonRetryableAiError(new Error('This model is currently experiencing high demand')),
    ).toBe(false);
    expect(isNonRetryableAiError(new Error('The service is currently unavailable.'))).toBe(false);
  });
});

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
