import { HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  AI_PROVIDER_NOT_CONFIGURED,
  ProviderSelectionService,
} from '../src/modules/ai/provider-selection/provider-selection.service';
import {
  PROVIDER_SELECTION_KEY,
  ProviderSelectionInputSchema,
  defaultSelection,
  mergeSelection,
  normaliseSelection,
  providerForTask,
} from '../src/modules/ai/provider-selection/provider-selection.types';
import { ProviderHealthService } from '../src/modules/ai/structured/provider-health.service';

/** A drizzle stand-in for the one settings row the service reads and writes. */
function fakeDb(initial: Record<string, unknown> | null = null) {
  let stored: string | null = initial ? JSON.stringify(initial) : null;
  const reads = vi.fn();
  const writes: Array<Record<string, unknown>> = [];
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            reads();
            return stored ? [{ key: PROVIDER_SELECTION_KEY, value: stored }] : [];
          },
        }),
      }),
    }),
    insert: () => ({
      values: (v: Record<string, unknown>) => ({
        onConflictDoUpdate: async () => {
          writes.push(v);
          stored = String(v.value);
        },
      }),
    }),
  };
  return { drizzle: { db }, reads, writes };
}

function makeService(opts: { stored?: Record<string, unknown> | null; claude?: boolean; openai?: boolean; aiEnabled?: boolean } = {}) {
  const config = {
    ai: {
      enabled: opts.aiEnabled ?? true,
      claudeEnabled: opts.claude ?? true,
      openaiApiKey: (opts.openai ?? true) ? 'sk-test' : '',
      openaiTasks: { tasks: {}, problems: [] },
    },
  };
  const health = new ProviderHealthService();
  const db = fakeDb(opts.stored ?? null);
  const svc = new ProviderSelectionService(db.drizzle as never, config as never, health);
  return { svc, health, ...db };
}

describe('provider selection types', () => {
  it('defaults to Claude when it is configured, else OpenAI, with fallback on and no overrides', () => {
    expect(defaultSelection(true)).toMatchObject({ primary: 'claude', fallbackEnabled: true });
    expect(defaultSelection(false).primary).toBe('openai');
    expect(Object.values(defaultSelection(true).overrides).every((v) => v === 'default')).toBe(true);
  });

  it('normalises junk and unknown values instead of trusting the stored row', () => {
    const s = normaliseSelection({ primary: 'gemini', overrides: { seo: 'openai', alt_text: 'nope', extra: 'claude' }, fallbackEnabled: 'yes' }, true);
    expect(s.primary).toBe('claude');
    expect(s.overrides.seo).toBe('openai');
    expect(s.overrides.alt_text).toBe('default');
    expect(s.overrides).not.toHaveProperty('extra');
    expect(typeof s.fallbackEnabled).toBe('boolean');
  });

  it('applies per-task overrides over the primary', () => {
    const s = mergeSelection(defaultSelection(true), { primary: 'claude', overrides: { alt_text: 'openai' } });
    expect(providerForTask(s, 'alt_text')).toBe('openai');
    expect(providerForTask(s, 'seo')).toBe('claude');
  });

  it('rejects unknown fields and providers in the admin input', () => {
    expect(ProviderSelectionInputSchema.safeParse({ primary: 'openai' }).success).toBe(true);
    expect(ProviderSelectionInputSchema.safeParse({ primary: 'gemini' }).success).toBe(false);
    expect(ProviderSelectionInputSchema.safeParse({ primary: 'openai', apiKey: 'sk-x' }).success).toBe(false);
    expect(ProviderSelectionInputSchema.safeParse({ primary: 'claude', overrides: { seo: 'gpt' } }).success).toBe(false);
  });
});

describe('ProviderSelectionService', () => {
  it('stores the selection in a non-public json setting and never a key', async () => {
    const { svc, writes } = makeService();
    await svc.save({ primary: 'openai', fallbackEnabled: false }, 'admin-1');
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ key: PROVIDER_SELECTION_KEY, type: 'json', isPublic: false });
    const value = JSON.parse(String(writes[0]!.value));
    expect(value).toMatchObject({ primary: 'openai', fallbackEnabled: false, updatedBy: 'admin-1' });
    expect(String(writes[0]!.value)).not.toMatch(/sk-|api[_-]?key/i);
  });

  it('caches reads, and a save takes effect immediately on this instance', async () => {
    const { svc, reads } = makeService({ stored: { primary: 'claude' } });
    await svc.get();
    await svc.get();
    expect(reads).toHaveBeenCalledTimes(1);
    await svc.save({ primary: 'openai' });
    expect((await svc.resolve('content_pack')).provider).toBe('openai');
    svc.invalidate();
    await svc.get();
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('re-reads the setting after the cache window, so another instance sees a save', async () => {
    vi.useFakeTimers();
    try {
      const { svc, reads } = makeService({ stored: { primary: 'claude' } });
      await svc.get();
      vi.advanceTimersByTime(31_000);
      await svc.get();
      expect(reads).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to the defaults when the settings read fails', async () => {
    const { svc } = makeService();
    (svc as unknown as { drizzle: { db: unknown } }).drizzle.db = { select: () => { throw new Error('db down'); } };
    expect((await svc.get()).primary).toBe('claude');
  });

  it('resolves to the selected provider when it is usable', async () => {
    const { svc } = makeService({ stored: { primary: 'openai' } });
    await expect(svc.resolve('seo')).resolves.toEqual({ provider: 'openai', fallbackEnabled: true });
  });

  it('uses the other provider when the selected one is out of credit and fallback is on', async () => {
    const { svc, health } = makeService({ stored: { primary: 'claude', fallbackEnabled: true } });
    health.recordFailure('claude', { kind: 'billing', message: 'credit balance is too low', retryable: false } as never);
    await expect(svc.resolve('alt_text')).resolves.toEqual({ provider: 'openai', fellBackFrom: 'claude', fallbackEnabled: true });
  });

  it('throws AI_PROVIDER_NOT_CONFIGURED with an actionable message when fallback is off', async () => {
    const { svc, health } = makeService({ stored: { primary: 'claude', fallbackEnabled: false } });
    health.recordFailure('claude', { kind: 'billing', message: 'credit balance is too low', retryable: false } as never);
    const err = await svc.resolve('content_pack').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(503);
    expect((err as HttpException).getResponse()).toMatchObject({ code: AI_PROVIDER_NOT_CONFIGURED, provider: 'claude' });
    expect(JSON.stringify((err as HttpException).getResponse())).toMatch(/switch to OpenAI in AI Settings/);
  });

  it('says which env var is missing when a provider has no key', async () => {
    const { svc } = makeService({ stored: { primary: 'openai', fallbackEnabled: false }, openai: false });
    const err = (await svc.resolve('seo').catch((e: unknown) => e)) as HttpException;
    expect(JSON.stringify(err.getResponse())).toMatch(/OPENAI_API_KEY/);
    expect(svc.configured('openai')).toBe(false);
  });

  it('treats both providers as unusable when AI is switched off', async () => {
    const { svc } = makeService({ aiEnabled: false });
    expect(svc.usable('claude')).toBe(false);
    expect(svc.usable('openai')).toBe(false);
    expect(svc.unusableReason('claude')).toMatch(/AI_ENABLED=false/);
  });

  it('a successful call closes the breaker again', async () => {
    const { svc, health } = makeService({ stored: { primary: 'claude', fallbackEnabled: false } });
    health.recordFailure('claude', { kind: 'auth', message: 'invalid x-api-key', retryable: false } as never);
    expect(svc.usable('claude')).toBe(false);
    health.recordSuccess('claude');
    expect(svc.usable('claude')).toBe(true);
    expect(health.lastError('claude')).toBeNull();
  });
});
