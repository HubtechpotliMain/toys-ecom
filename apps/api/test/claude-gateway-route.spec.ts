import { HttpException, HttpStatus } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ClaudeGatewayRoute, toClaudeParams } from '../src/modules/ai/claude/claude-gateway-route';
import { AiGatewayService } from '../src/modules/ai/gateway/ai-gateway.service';
import { estimateTokenCost } from '../src/modules/ai/cost/token-pricing';
import type { AiGatewayRequest, PreparedAiRequest } from '../src/modules/ai/gateway/gateway.types';

const SEO_JSON = '{"meta_title":"Rainbow Stacking Rings | Khilona Junction","meta_description":"Seven beech-wood rings."}';

function prepared(over: Partial<PreparedAiRequest> = {}): PreparedAiRequest {
  return {
    correlationId: 'c1',
    messages: [
      { role: 'system', content: 'You are an SEO specialist.' },
      { role: 'user', content: 'Write meta for Rainbow Stacking Rings.' },
    ],
    variables: {},
    systemPrompt: 'You are an SEO specialist.',
    userPrompt: 'Write meta for Rainbow Stacking Rings.',
    responseFormat: 'json',
    requestHash: 'h',
    useCache: false,
    injection: { flagged: false, matches: [] },
    ...over,
  };
}

function claudeMessage(over: Record<string, unknown> = {}) {
  return {
    model: 'claude-opus-5-5',
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: SEO_JSON }],
    usage: { input_tokens: 900, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    ...over,
  };
}

function route(opts: { enabled?: boolean; create?: ReturnType<typeof vi.fn>; budget?: ReturnType<typeof vi.fn> } = {}) {
  const create = opts.create ?? vi.fn().mockResolvedValue(claudeMessage());
  const client = {
    enabled: opts.enabled ?? true,
    models: { content: 'claude-opus-5-5', vision: 'claude-sonnet-5-5', judge: 'claude-sonnet-5-5' },
    sdk: () => ({ messages: { create } }),
  };
  const content = { assertWithinBudget: opts.budget ?? vi.fn().mockResolvedValue(undefined) };
  const repo = { logCall: vi.fn().mockResolvedValue(undefined) };
  return { r: new ClaudeGatewayRoute(client as never, content as never, repo as never), create, content, repo };
}

const seoRequest: AiGatewayRequest = { module: 'seo', feature: 'product_meta', responseFormat: 'json' };

describe('ClaudeGatewayRoute.handles', () => {
  it('takes admin SEO requests when Claude is enabled', () => {
    expect(route().r.handles(seoRequest, prepared())).toBe(true);
  });

  it('leaves customer and other modules on the OpenAI/Gemini chain', () => {
    const { r } = route();
    for (const module of ['customer', 'support', 'marketing', 'product', 'image']) {
      expect(r.handles({ ...seoRequest, module }, prepared())).toBe(false);
    }
  });

  it('does nothing while Claude is disabled', () => {
    expect(route({ enabled: false }).r.handles(seoRequest, prepared())).toBe(false);
  });

  it('respects an explicit other provider and keeps image requests off Claude', () => {
    const { r } = route();
    expect(r.handles({ ...seoRequest, provider: 'gemini' }, prepared())).toBe(false);
    expect(r.handles(seoRequest, prepared({ images: [{ mimeType: 'image/png', data: 'x' }] }))).toBe(false);
  });
});

describe('ClaudeGatewayRoute.complete', () => {
  it('checks the spend cap before calling Claude and returns the text', async () => {
    const { r, create, content } = route();
    const result = await r.complete(seoRequest, prepared());
    expect(content.assertWithinBudget).toHaveBeenCalledOnce();
    expect(content.assertWithinBudget.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]!);
    expect(result).toMatchObject({ provider: 'claude', model: 'claude-opus-5-5', content: SEO_JSON, promptTokens: 900, completionTokens: 300 });
  });

  it('never calls Claude once the cap is reached', async () => {
    const budget = vi.fn().mockRejectedValue(new HttpException('cap', HttpStatus.PAYMENT_REQUIRED));
    const { r, create } = route({ budget });
    await expect(r.complete(seoRequest, prepared())).rejects.toBeInstanceOf(HttpException);
    expect(create).not.toHaveBeenCalled();
  });

  it('records why Claude did not answer, at zero cost, so the admin can see it', async () => {
    const create = vi.fn().mockRejectedValue(new Error('401 invalid x-api-key'));
    const { r, repo } = route({ create });
    await expect(r.complete(seoRequest, prepared())).rejects.toThrow(/invalid x-api-key/);
    expect(repo.logCall).toHaveBeenCalledOnce();
    expect(repo.logCall.mock.calls[0]![0]).toMatchObject({
      module: 'seo',
      status: 'error',
      costUsd: 0,
      error: '401 invalid x-api-key',
    });
  });

  it('still falls back when writing that log row fails', async () => {
    const create = vi.fn().mockRejectedValue(new Error('overloaded'));
    const { r, repo } = route({ create });
    repo.logCall.mockRejectedValue(new Error('db down'));
    await expect(r.complete(seoRequest, prepared())).rejects.toThrow('overloaded');
  });

  it('records the cost of a billed but unusable reply, then fails', async () => {
    const create = vi.fn().mockResolvedValue(claudeMessage({ stop_reason: 'max_tokens', content: [] }));
    const { r, repo } = route({ create });
    await expect(r.complete(seoRequest, prepared())).rejects.toThrow(/max_tokens/);
    expect(repo.logCall).toHaveBeenCalledOnce();
    const row = repo.logCall.mock.calls[0]![0];
    expect(row).toMatchObject({ module: 'seo', status: 'error', inputTokens: 900, outputTokens: 300 });
    expect(row.costUsd).toBeGreaterThan(0);
  });
});

describe('toClaudeParams', () => {
  it('moves system text to `system`, adds the JSON rule, and sends no sampling parameters', () => {
    const p = toClaudeParams('claude-opus-5-5', prepared());
    expect(p.system).toContain('You are an SEO specialist.');
    expect(p.system).toContain('one JSON object only');
    expect(p.messages).toEqual([{ role: 'user', content: 'Write meta for Rainbow Stacking Rings.' }]);
    expect(p).not.toHaveProperty('temperature');
    expect(p).not.toHaveProperty('top_p');
  });

  it('starts with a user turn even when the prompt is system-only', () => {
    const p = toClaudeParams('claude-opus-5-5', prepared({ messages: [{ role: 'system', content: 'Only system.' }] }));
    expect(p.messages[0]!.role).toBe('user');
  });
});

describe('estimateTokenCost for Claude', () => {
  it('prices Claude from the Claude table, not as Gemini', () => {
    // Opus 5.5: $4 in, $20 out per million tokens.
    expect(estimateTokenCost('claude-opus-5-5', 1_000_000, 1_000_000)).toBeCloseTo(24);
    expect(estimateTokenCost('claude-opus-5-5-20261101', 1_000_000, 0)).toBeCloseTo(4);
  });
});

describe('AiGatewayService with the Claude route', () => {
  function gateway(claudeRoute: unknown, chainContent = SEO_JSON) {
    const g = new AiGatewayService(
      { ai: { enabled: true, maxConcurrent: 4, allowStub: false, cacheTtlSeconds: 60 } } as never,
      {} as never,
      {} as never,
      { isDegraded: true } as never,
      claudeRoute as never,
    );
    const internals = g as unknown as Record<string, unknown>;
    internals.prepareRequest = vi.fn().mockResolvedValue(prepared());
    internals.logError = vi.fn().mockResolvedValue(undefined);
    internals.finalizeSuccess = vi.fn((_req, _prep, result: { provider: string }) => Promise.resolve({ provider: result.provider }));
    const chain = vi.fn().mockResolvedValue({
      result: { content: chainContent, model: 'gpt-6.1-terra', provider: 'openai', promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      failoverAttempts: 0,
    });
    internals.completeWithFailover = chain;
    return { g, chain };
  }

  it('answers SEO from Claude without touching OpenAI/Gemini', async () => {
    const { r } = route();
    const { g, chain } = gateway(r);
    await expect(g.complete(seoRequest)).resolves.toEqual({ provider: 'claude' });
    expect(chain).not.toHaveBeenCalled();
  });

  it('falls back to the normal chain when Claude fails', async () => {
    const { r } = route({ create: vi.fn().mockRejectedValue(new Error('overloaded')) });
    const { g, chain } = gateway(r);
    await expect(g.complete(seoRequest)).resolves.toEqual({ provider: 'openai' });
    expect(chain).toHaveBeenCalledOnce();
  });

  it('falls back when Claude returns JSON that does not parse, and still records its cost', async () => {
    const { r, repo } = route({ create: vi.fn().mockResolvedValue(claudeMessage({ content: [{ type: 'text', text: 'not json at all' }] })) });
    const { g, chain } = gateway(r);
    await expect(g.complete(seoRequest)).resolves.toEqual({ provider: 'openai' });
    expect(chain).toHaveBeenCalledOnce();
    expect(repo.logCall).toHaveBeenCalledOnce();
    expect(repo.logCall.mock.calls[0]![0].costUsd).toBeGreaterThan(0);
  });

  it('keeps customer requests on the chain even with Claude enabled', async () => {
    const { r, create } = route();
    const { g, chain } = gateway(r);
    await g.complete({ ...seoRequest, module: 'customer' });
    expect(create).not.toHaveBeenCalled();
    expect(chain).toHaveBeenCalledOnce();
  });
});
