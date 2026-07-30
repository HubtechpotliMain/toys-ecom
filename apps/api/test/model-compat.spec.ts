import { describe, expect, it } from 'vitest';
import { resolveModelForProvider } from '../src/modules/ai/providers/model-compat';

describe('resolveModelForProvider', () => {
  const defaults = { openai: 'gpt-4o-mini', gemini: 'gemini-2.5-flash' };

  it('replaces gpt models when provider is gemini', () => {
    expect(resolveModelForProvider('gemini', 'gpt-4o-mini', defaults)).toBe('gemini-2.5-flash');
  });

  it('keeps gemini models for gemini provider', () => {
    expect(resolveModelForProvider('gemini', 'gemini-2.0-flash', defaults)).toBe('gemini-2.0-flash');
  });

  it('strips models/ prefix for gemini', () => {
    expect(resolveModelForProvider('gemini', 'models/gemini-2.5-flash', defaults)).toBe(
      'gemini-2.5-flash',
    );
  });

  it('replaces gemini models when provider is openai', () => {
    expect(resolveModelForProvider('openai', 'gemini-2.5-flash', defaults)).toBe('gpt-4o-mini');
  });
});
