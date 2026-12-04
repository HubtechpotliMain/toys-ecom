import { HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ClaudeGatewayRoute } from '../src/modules/ai/claude/claude-gateway-route';
import { GatewayProviderRouting } from '../src/modules/ai/gateway/gateway-provider-routing';
import { StructuredAiService } from '../src/modules/ai/structured/structured-ai.service';
import type { AiGatewayRequest, PreparedAiRequest } from '../src/modules/ai/gateway/gateway.types';
import type { StructuredAiClient } from '../src/modules/ai/structured/structured-ai.types';
import { OPENAI_TASKS_DEFAULT, healthStub, selectionStub, type SelectionStubOptions } from './helpers/structured-ai';

const billing = { claude: () => Object.assign(new Error('Your credit balance is too low to access the Anthropic API.'), { status: 400 }), openai: () => Object.assign(new Error('You exceeded your current quota'), { status: 429, code: 'insufficient_quota' }) };

function service(opts: SelectionStubOptions = {}) {
  const selection = selectionStub(opts);
  const health = healthStub();
  const claude = { provider: 'claude', modelFor: () => 'claude-opus-5-5', generate: vi.fn() } as unknown as StructuredAiClient;
  const openai = { provider: 'openai', modelFor: () => 'gpt-6.2-sol', generate: vi.fn() } as unknown as StructuredAiClient;
  const svc = new StructuredAiService(selection as never, health as never, claude as never, openai as never);
  return { svc, selection, health, claude, openai };
}

describe('StructuredAiService.run (provider choice and fallback)', () => {
  it('calls the selected provider with its own client', async () => {
    const { svc, openai } = service({ provider: 'openai' });
    const call = vi.fn(async (p: string, c: StructuredAiClient) => `${p}:${c.provider}`);
    await expect(svc.run('seo', call)).resolves.toEqual({ value: 'openai:openai', provider: 'openai' });
    expect(call).toHaveBeenCalledWith('openai', openai);
  });

  it('retries once on the other provider when Claude is out of credit and fallback is on, logging both attempts', async () => {
    const { svc, health } = service({ provider: 'claude', fallbackEnabled: true, usable: ['claude', 'openai'] });
    const failed = vi.fn();
    const call = vi.fn(async (p: string) => {
      if (p === 'claude') throw billing.claude();
      return 'drafted by openai';
    });
    const out = await svc.run('content_pack', call, { onFailedAttempt: failed });
    expect(out).toEqual({ value: 'drafted by openai', provider: 'openai', fellBackFrom: 'claude' });
    expect(call.mock.calls.map((c) => c[0])).toEqual(['claude', 'openai']);
    expect(failed).toHaveBeenCalledOnce();
    expect(failed.mock.calls[0]![0]).toBe('claude');
    expect(failed.mock.calls[0]![2]).toMatchObject({ kind: 'billing' });
    expect(health.recordFailure).toHaveBeenCalledWith('claude', expect.objectContaining({ kind: 'billing' }));
    expect(health.recordSuccess).toHaveBeenCalledWith('openai');
  });

  it('falls back from OpenAI to Claude the same way', async () => {
    const { svc } = service({ provider: 'openai', fallbackEnabled: true, usable: ['claude', 'openai'] });
    const call = vi.fn(async (p: string) => {
      if (p === 'openai') throw billing.openai();
      return 'ok';
    });
    await expect(svc.run('alt_text', call)).resolves.toMatchObject({ provider: 'claude', fellBackFrom: 'openai' });
  });

  it('without fallback, answers with a clear admin error naming the fix', async () => {
    const { svc } = service({ provider: 'claude', fallbackEnabled: false, usable: ['claude', 'openai'] });
    const err = (await svc.run('content_pack', async () => { throw billing.claude(); }).catch((e: unknown) => e)) as HttpException;
    expect(err).toBeInstanceOf(HttpException);
    expect(err.getStatus()).toBe(503);
    expect(err.getResponse()).toMatchObject({ code: 'AI_PROVIDER_BILLING', provider: 'claude' });
    expect(JSON.stringify(err.getResponse())).toMatch(/Claude credit exhausted — switch to OpenAI in AI Settings/);
  });

  it('does not fall back when the other provider is not usable', async () => {
    const { svc } = service({ provider: 'claude', fallbackEnabled: true, usable: ['claude'] });
    const call = vi.fn(async () => { throw billing.claude(); });
    await expect(svc.run('seo', call)).rejects.toBeInstanceOf(HttpException);
    expect(call).toHaveBeenCalledOnce();
  });

  it('reports a rejected key as AI_PROVIDER_AUTH', async () => {
    const { svc } = service({ provider: 'openai' });
    const err = (await svc.run('seo', async () => { throw Object.assign(new Error('Incorrect API key'), { status: 401 }); }).catch((e: unknown) => e)) as HttpException;
    expect(err.getResponse()).toMatchObject({ code: 'AI_PROVIDER_AUTH', provider: 'openai' });
  });

  it('turns a permanent error on the fallback provider into the same admin error', async () => {
    const { svc } = service({ provider: 'claude', fallbackEnabled: true, usable: ['claude', 'openai'] });
    const err = (await svc.run('seo', async (p) => { throw billing[p](); }).catch((e: unknown) => e)) as HttpException;
    expect(err.getResponse()).toMatchObject({ code: 'AI_PROVIDER_BILLING', provider: 'openai' });
  });

  it('does not fall back on ordinary errors (rate limit, bad output)', async () => {
    const { svc } = service({ provider: 'claude', fallbackEnabled: true, usable: ['claude', 'openai'] });
    const err = Object.assign(new Error('rate limited'), { status: 429 });
    const call = vi.fn(async () => { throw err; });
    await expect(svc.run('seo', call)).rejects.toBe(err);
    expect(call).toHaveBeenCalledOnce();
  });

  it('a forced provider skips the selection and the fallback (collecting a Claude batch)', async () => {
    const { svc, selection } = service({ provider: 'openai', fallbackEnabled: true, usable: ['claude', 'openai'] });
    const call = vi.fn(async (p: string) => p);
    await expect(svc.run('content_pack', call, { provider: 'claude' })).resolves.toEqual({ value: 'claude', provider: 'claude' });
    expect(selection.resolve).not.toHaveBeenCalled();
  });

  it('does not mark a provider unhealthy for our own spend cap', async () => {
    const { svc, health } = service({ provider: 'openai' });
    await expect(svc.run('seo', async () => { throw new HttpException('AI spend cap reached', 402); })).rejects.toBeInstanceOf(HttpException);
    expect(health.recordFailure).not.toHaveBeenCalled();
  });
});

function prepared(over: Partial<PreparedAiRequest> = {}): PreparedAiRequest {
  return {
    correlationId: 'c1',
    messages: [{ role: 'user', content: 'x' }],
    variables: {},
    systemPrompt: 's',
    userPrompt: 'x',
    responseFormat: 'json',
    requestHash: 'h',
    useCache: false,
    injection: { flagged: false, matches: [] },
    ...over,
  } as PreparedAiRequest;
}

function claudeRoute(enabled = true) {
  const client = { enabled, models: { content: 'claude-opus-5-5' }, sdk: () => ({}) };
  return new ClaudeGatewayRoute(client as never, {} as never, {} as never);
}

describe('ClaudeGatewayRoute.handles with an AI Settings selection', () => {
  const req = (module: string, extra: Partial<AiGatewayRequest> = {}): AiGatewayRequest => ({ module, feature: 'f', ...extra }) as AiGatewayRequest;

  it('keeps the original SEO-only behaviour when there is no selection', () => {
    const r = claudeRoute();
    expect(r.handles(req('seo'), prepared())).toBe(true);
    expect(r.handles(req('product'), prepared())).toBe(false);
  });

  it('takes seo, product and cms when Claude is selected, and never customer modules', () => {
    const r = claudeRoute();
    for (const m of ['seo', 'product', 'cms']) expect(r.handles(req(m), prepared(), 'claude')).toBe(true);
    for (const m of ['customer', 'support', 'chat', 'search', 'marketing']) expect(r.handles(req(m), prepared(), 'claude')).toBe(false);
  });

  it('steps aside when OpenAI is selected', () => {
    expect(claudeRoute().handles(req('seo'), prepared(), 'openai')).toBe(false);
  });

  it('steps aside when Claude is off, a request names another provider, or there are images', () => {
    expect(claudeRoute(false).handles(req('seo'), prepared(), 'claude')).toBe(false);
    expect(claudeRoute().handles(req('seo', { provider: 'openai' } as never), prepared(), 'claude')).toBe(false);
    expect(claudeRoute().handles(req('seo'), prepared({ images: [{ url: 'https://x/a.jpg' }] } as never), 'claude')).toBe(false);
  });
});

describe('GatewayProviderRouting', () => {
  const config = { ai: { openaiTasks: OPENAI_TASKS_DEFAULT } };

  it('maps admin modules to tasks and leaves every other module alone', async () => {
    const selection = selectionStub({ provider: 'openai' });
    const routing = new GatewayProviderRouting(selection as never, config as never);
    await expect(routing.plan({ module: 'seo' } as never)).resolves.toMatchObject({ task: 'seo', provider: 'openai' });
    await expect(routing.plan({ module: 'product' } as never)).resolves.toMatchObject({ task: 'product_complete' });
    await expect(routing.plan({ module: 'cms' } as never)).resolves.toMatchObject({ task: 'longform' });
    for (const module of ['customer', 'support', 'chat', 'search']) await expect(routing.plan({ module } as never)).resolves.toBeNull();
    await expect(routing.plan({ module: 'seo', provider: 'gemini' } as never)).resolves.toBeNull();
  });

  it('points the chain at the task model and effort, replacing a Claude model id', () => {
    const routing = new GatewayProviderRouting(selectionStub() as never, config as never);
    const p = prepared({ model: 'claude-opus-5-5' } as never);
    routing.applyOpenAi(p, 'seo');
    expect(p).toMatchObject({ preferredProvider: 'openai', model: 'gpt-6.2-sol', reasoningEffort: 'low' });
    const keep = prepared({ model: 'gpt-6.2-astra' } as never);
    routing.applyOpenAi(keep, 'longform');
    expect(keep.model).toBe('gpt-6.2-astra');
  });
});
