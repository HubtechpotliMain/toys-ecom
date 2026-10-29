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

  describe('OPENAI_MODEL vs the model stored on prompt versions', () => {
    const configured = { openai: 'gpt-6.1-terra', gemini: 'gemini-3.6-flash' };

    it('ignores the legacy gpt-4o-mini seeded on prompt versions', () => {
      expect(resolveModelForProvider('openai', 'gpt-4o-mini', configured)).toBe('gpt-6.1-terra');
      expect(resolveModelForProvider('openai', 'gpt-4o-mini-2024-07-18', configured)).toBe('gpt-6.1-terra');
      expect(resolveModelForProvider('openai', 'gpt-4-turbo', configured)).toBe('gpt-6.1-terra');
    });

    it('honours an explicit newer model chosen for a prompt', () => {
      expect(resolveModelForProvider('openai', 'gpt-6-luna', configured)).toBe('gpt-6-luna');
    });

    it('uses the configured model when no model is requested', () => {
      expect(resolveModelForProvider('openai', undefined, configured)).toBe('gpt-6.1-terra');
    });

    it('keeps a legacy request when the configured model is itself legacy', () => {
      expect(resolveModelForProvider('openai', 'gpt-4o', { openai: 'gpt-4o-mini', gemini: 'x' })).toBe('gpt-4o');
    });
  });

  it('replaces gemini models when provider is openai', () => {
    expect(resolveModelForProvider('openai', 'gemini-3.6-flash', defaults)).toBe('gpt-4o-mini');
  });
});
