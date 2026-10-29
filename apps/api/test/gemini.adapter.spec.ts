import { describe, expect, it } from 'vitest';
import { GeminiProviderAdapter } from '../src/modules/ai/providers/gemini.adapter';
import type { AppConfigService } from '../src/config/config.service';

function makeConfig(overrides: Partial<AppConfigService['ai']> = {}) {
  return {
    ai: {
      openaiApiKey: undefined,
      openaiModel: 'gpt-4o-mini',
      openaiEnabled: false,
      geminiApiKey: undefined,
      geminiModel: 'gemini-3.6-flash',
      geminiFastModel: 'gemini-3.5-flash',
      geminiSmartModel: 'gemini-3.6-flash',
      geminiFallbackModel: 'gemini-3.5-flash-lite',
      geminiEnabled: false,
      defaultProvider: 'gemini' as const,
      allowStub: true,
      maxRetries: 2,
      strictSecurity: false,
      cacheEnabled: true,
      cacheTtlSeconds: 3600,
      streamEnabled: true,
      jobConcurrency: 2,
      maxConcurrent: 12,
      ...overrides,
    },
  } as AppConfigService;
}

describe('GeminiProviderAdapter', () => {
  it('is not configured without an API key', async () => {
    const adapter = new GeminiProviderAdapter(makeConfig());
    expect(adapter.isConfigured()).toBe(false);
    await expect(
      adapter.complete({ messages: [{ role: 'user', content: 'Hi' }] }),
    ).rejects.toThrow('Gemini is not configured');
  });

  it('counts thinking tokens as completion tokens', async () => {
    const adapter = new GeminiProviderAdapter(
      makeConfig({ geminiApiKey: 'test-key', geminiEnabled: true }),
    );
    (adapter as unknown as { client: unknown }).client = {
      models: {
        generateContent: async () => ({
          text: '{"ok":true}',
          candidates: [{ finishReason: 'STOP' }],
          usageMetadata: {
            promptTokenCount: 100,
            candidatesTokenCount: 20,
            thoughtsTokenCount: 50,
            totalTokenCount: 170,
          },
        }),
      },
    };
    const res = await adapter.complete({ messages: [{ role: 'user', content: 'Hi' }] });
    expect(res.promptTokens).toBe(100);
    expect(res.completionTokens).toBe(70);
    expect(res.totalTokens).toBe(170);
  });

  it('is configured when a Gemini API key is present', () => {
    const adapter = new GeminiProviderAdapter(
      makeConfig({ geminiApiKey: 'test-key', geminiEnabled: true }),
    );
    expect(adapter.isConfigured()).toBe(true);
  });
});
