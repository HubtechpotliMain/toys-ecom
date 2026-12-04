import { describe, expect, it, vi } from 'vitest';
import { OpenAiStructuredClient, openAiResult } from '../src/modules/ai/structured/openai-structured.client';
import { toOpenAiStrictSchema } from '../src/modules/ai/structured/openai-schema';
import { asMessageLike, fromClaudeParams, type StructuredRequest } from '../src/modules/ai/structured/structured-ai.types';
import { classifyAiError, classifyOpenAiError } from '../src/modules/ai/claude/alt-gallery/openai-errors';
import { OPENAI_TASKS_DEFAULT } from './helpers/structured-ai';

const SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    alt: { type: 'string' },
    count: { type: 'integer', description: '{minimum: -9007199254740991, maximum: 9007199254740991}' },
    view: { enum: ['main', 'detail'] },
    note: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
    nested: { type: 'object', properties: { a: { type: 'string' } } },
  },
};

function completion(text: string, over: Record<string, unknown> = {}) {
  return {
    id: 'chatcmpl-1',
    model: 'gpt-6.1-terra-2026-11-01',
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: text, refusal: null } }],
    usage: { prompt_tokens: 1000, completion_tokens: 200, prompt_tokens_details: { cached_tokens: 400 } },
    ...over,
  };
}

function apiError(status: number, message: string, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error(message), { status, ...extra });
}

function makeClient(replies: unknown[], cfg: Partial<{ visionDetail: string; key: string }> = {}) {
  const create = vi.fn();
  for (const r of replies) {
    if (r instanceof Error) create.mockRejectedValueOnce(r);
    else create.mockResolvedValueOnce(r);
  }
  const config = { ai: { enabled: true, openaiApiKey: cfg.key ?? 'sk-test', openaiVisionDetail: cfg.visionDetail ?? 'high', openaiTasks: OPENAI_TASKS_DEFAULT } };
  const client = new OpenAiStructuredClient(config as never);
  client.useSdk({ chat: { completions: { create } } } as never);
  client.fetchImage = vi.fn(async () => ({ mimeType: 'image/webp', data: 'QUJD' }));
  return { client, create };
}

const altRequest = (over: Partial<StructuredRequest> = {}): StructuredRequest => ({
  task: 'alt_text',
  system: 'You write alt text.',
  content: [
    { type: 'text', text: 'Product: toy car' },
    { type: 'image', url: 'https://media.example.com/a.webp' },
  ],
  jsonSchema: SCHEMA,
  schemaName: 'alt text',
  maxTokens: 2000,
  ...over,
});

describe('toOpenAiStrictSchema', () => {
  it('makes every object strict and every property required, and drops keywords strict mode refuses', () => {
    const s = toOpenAiStrictSchema(SCHEMA) as Record<string, any>;
    expect(s.$schema).toBeUndefined();
    expect(s.additionalProperties).toBe(false);
    expect(s.required).toEqual(['alt', 'count', 'view', 'note', 'nested']);
    expect(s.properties.nested).toMatchObject({ additionalProperties: false, required: ['a'] });
    expect(s.properties.note.default).toBeUndefined();
    expect(s.properties.view.type).toBe('string');
    expect(s.properties.count.description).toBeUndefined();
  });
});

describe('OpenAiStructuredClient', () => {
  it('sends strict Structured Outputs, the task model and effort, and images as image_url with the configured detail', async () => {
    const { client, create } = makeClient([completion('{"alt":"Red toy car"}')]);
    const r = await client.generate(altRequest());
    const params = create.mock.calls[0]![0] as Record<string, any>;
    expect(params.model).toBe('gpt-6.1-terra');
    expect(params.reasoning_effort).toBe('low');
    expect(params.max_completion_tokens).toBe(2000);
    expect(params).not.toHaveProperty('max_tokens');
    expect(params).not.toHaveProperty('temperature');
    expect(params.response_format).toMatchObject({ type: 'json_schema', json_schema: { name: 'alt_text', strict: true } });
    expect(params.messages[0]).toEqual({ role: 'system', content: 'You write alt text.' });
    expect(params.messages[1].content[1]).toEqual({ type: 'image_url', image_url: { url: 'https://media.example.com/a.webp', detail: 'high' } });
    expect(r).toMatchObject({ provider: 'openai', model: 'gpt-6.1-terra-2026-11-01', text: '{"alt":"Red toy car"}', stop: 'end' });
    expect(r.usage).toEqual({ inputTokens: 1000, cachedInputTokens: 400, cacheWriteTokens: 0, outputTokens: 200 });
    expect(r.costUsd).toBeGreaterThan(0);
  });

  it('sends base64 images as data URLs', async () => {
    const { client, create } = makeClient([completion('{}')], { visionDetail: 'low' });
    await client.generate(altRequest({ content: [{ type: 'image', data: 'AAAA', mimeType: 'image/png' }] }));
    const part = (create.mock.calls[0]![0] as any).messages[1].content[0];
    expect(part).toEqual({ type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA', detail: 'low' } });
  });

  it('retries once with inline base64 images when OpenAI cannot download the URL', async () => {
    const { client, create } = makeClient([apiError(400, 'Error while downloading https://media.example.com/a.webp'), completion('{}')]);
    await client.generate(altRequest());
    expect(create).toHaveBeenCalledTimes(2);
    expect((create.mock.calls[1]![0] as any).messages[1].content[1].image_url.url).toBe('data:image/webp;base64,QUJD');
    expect(client.fetchImage).toHaveBeenCalledWith('https://media.example.com/a.webp');
  });

  it('falls back to json_object with the schema in the instructions when strict mode is refused', async () => {
    const { client, create } = makeClient([apiError(400, "Invalid schema for response_format 'alt_text'"), completion('{"alt":"x"}')]);
    const r = await client.generate(altRequest());
    const second = create.mock.calls[1]![0] as any;
    expect(second.response_format).toEqual({ type: 'json_object' });
    expect(second.messages[0].content).toContain('matching this JSON schema');
    expect(r.structuredFallback).toBe(true);
  });

  it('rethrows other errors untouched', async () => {
    const err = apiError(429, 'You exceeded your current quota', { code: 'insufficient_quota' });
    const { client } = makeClient([err]);
    await expect(client.generate(altRequest())).rejects.toBe(err);
  });

  it('never sends a Claude model id to OpenAI', async () => {
    const { client, create } = makeClient([completion('{}')]);
    await client.generate(altRequest({ openaiModel: 'claude-opus-5-5' }));
    expect((create.mock.calls[0]![0] as any).model).toBe('gpt-6.1-terra');
  });

  it('maps tasks to their models and never sends effort "none" to a model that rejects it', () => {
    const { client } = makeClient([]);
    const p = client.buildParams({ task: 'content_pack', system: 's', content: 'c', schemaName: 'x', maxTokens: 10 }, { strict: false });
    expect(p.model).toBe('gpt-6.2-sol');
    expect(p.reasoning_effort).toBe('medium');
    const forced = client.buildParams({ task: 'longform', system: 's', content: 'c', schemaName: 'x', maxTokens: 10, openaiEffort: 'none' }, { strict: false });
    expect(forced.model).toBe('gpt-6.2-astra');
    expect(forced.reasoning_effort).not.toBe('none');
  });

  it('refuses to run without an API key', async () => {
    const config = { ai: { enabled: true, openaiApiKey: '', openaiVisionDetail: 'high', openaiTasks: OPENAI_TASKS_DEFAULT } };
    const client = new OpenAiStructuredClient(config as never);
    await expect(client.generate(altRequest())).rejects.toThrow(/OPENAI_API_KEY/);
  });

  it('reports refusals and truncation as stop kinds the parsers understand', () => {
    const refused = openAiResult(completion('', { choices: [{ finish_reason: 'stop', message: { content: null, refusal: 'I cannot help' } }] }) as never, 'gpt-6.1-terra', 1);
    expect(refused.stop).toBe('refusal');
    expect(asMessageLike(refused).stop_reason).toBe('refusal');
    const cut = openAiResult(completion('{"a"', { choices: [{ finish_reason: 'length', message: { content: '{"a"' } }] }) as never, 'gpt-6.1-terra', 1);
    expect(asMessageLike(cut).stop_reason).toBe('max_tokens');
  });
});

describe('fromClaudeParams', () => {
  it('derives the OpenAI request from the Claude params without losing images or the schema', () => {
    const req = fromClaudeParams({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      system: [{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'facts' },
            { type: 'image', source: { type: 'url', url: 'https://x/a.jpg' } },
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'ZZ' } },
          ],
        },
      ],
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
    } as never);
    expect(req.system).toBe('A\n\nB');
    expect(req.maxTokens).toBe(4000);
    expect(req.jsonSchema).toBe(SCHEMA);
    expect(req.content).toEqual([
      { type: 'text', text: 'facts' },
      { type: 'image', url: 'https://x/a.jpg' },
      { type: 'image', data: 'ZZ', mimeType: 'image/png' },
    ]);
  });
});

describe('classifyOpenAiError', () => {
  it('treats exhausted quota and spend limits as permanent billing errors', () => {
    for (const err of [
      apiError(429, 'You exceeded your current quota, please check your plan and billing details.', { code: 'insufficient_quota' }),
      apiError(429, 'limit', { error: { code: 'project_spend_limit_exceeded' } }),
    ]) {
      expect(classifyOpenAiError(err)).toMatchObject({ kind: 'billing', permanent: true, retryable: false });
    }
  });

  it('separates a rejected key, rate limits, server errors, timeouts and bad requests', () => {
    expect(classifyOpenAiError(apiError(401, 'Incorrect API key provided: sk-abc123'))).toMatchObject({ kind: 'auth', permanent: true });
    expect(classifyOpenAiError(apiError(429, 'Rate limit reached', { headers: { 'retry-after': '7' } }))).toMatchObject({ kind: 'rate_limit', retryable: true, retryAfterMs: 7000 });
    expect(classifyOpenAiError(apiError(503, 'overloaded'))).toMatchObject({ kind: 'server', retryable: true });
    expect(classifyOpenAiError(Object.assign(new Error('Request timed out.'), { name: 'APIConnectionTimeoutError' }))).toMatchObject({ kind: 'timeout' });
    expect(classifyOpenAiError(apiError(400, 'Invalid parameter'))).toMatchObject({ kind: 'invalid_request', permanent: false });
    expect(classifyOpenAiError(apiError(402, 'AI spend cap reached'))).toMatchObject({ kind: 'spend_cap' });
  });

  it('never repeats a key in the message', () => {
    const info = classifyOpenAiError(apiError(400, 'bad request for key sk-proj-abcdEFGH_1234'));
    expect(info.message).not.toContain('sk-proj-abcdEFGH_1234');
  });

  it('routes to the classifier of the provider that failed', () => {
    const quota = apiError(429, 'You exceeded your current quota', { code: 'insufficient_quota' });
    expect(classifyAiError('openai', quota).kind).toBe('billing');
    const claudeCredit = apiError(400, 'Your credit balance is too low to access the Anthropic API.');
    expect(classifyAiError('claude', claudeCredit).kind).toBe('billing');
  });
});
