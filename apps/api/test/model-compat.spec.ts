import { describe, expect, it } from 'vitest';
import { resolveModelForProvider } from '../src/modules/ai/providers/model-compat';

describe('resolveModelForProvider', () => {
  const defaults = { openai: 'gpt-4o-mini', gemini: 'gemini-3.6-flash' };

  it('replaces gpt models when provider is gemini', () => {
    expect(resolveModelForProvider('gemini', 'gpt-4o-mini', defaults)).toBe('gemini-3.6-flash');
  });

  it('keeps gemini models for gemini provider', () => {
    expect(resolveModelForProvider('gemini', 'gemini-3.5-flash-lite', defaults)).toBe(
      'gemini-3.5-flash-lite',
    );
  });

  it('strips models/ prefix for gemini', () => {
    expect(resolveModelForProvider('gemini', 'models/gemini-3.6-flash', defaults)).toBe(
      'gemini-3.6-flash',
    );
  });

  it('replaces deprecated gemini-2.5 models with the configured primary', () => {
    expect(resolveModelForProvider('gemini', 'gemini-2.5-flash', defaults)).toBe('gemini-3.6-flash');
  });

  it('replaces gemini models when provider is openai', () => {
    expect(resolveModelForProvider('openai', 'gemini-3.6-flash', defaults)).toBe('gpt-4o-mini');
  });
});
