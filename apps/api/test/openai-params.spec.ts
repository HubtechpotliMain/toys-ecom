import { describe, expect, it } from 'vitest';
import { buildOpenAiParams } from '../src/modules/ai/providers/openai.adapter';

// Regressions found by the first live call with OPENAI_MODEL=gpt-6.1-terra:
//   400 "'max_tokens' is not supported ... use 'max_completion_tokens'"
//   400 "'temperature' does not support 0.2 ... only the default (1)"
//   reasoning consumed the whole completion cap and returned no JSON.
describe('buildOpenAiParams', () => {
  const input = { messages: [{ role: 'user' as const, content: 'x' }], temperature: 0.2, maxTokens: 400, responseFormat: 'json' as const };

  it('uses max_completion_tokens, omits temperature and disables reasoning for current models', () => {
    const p = buildOpenAiParams(input, 'gpt-6.1-terra') as Record<string, unknown>;
    expect(p).toMatchObject({ model: 'gpt-6.1-terra', max_completion_tokens: 400, reasoning_effort: 'none', response_format: { type: 'json_object' } });
    expect(p).not.toHaveProperty('max_tokens');
    expect(p).not.toHaveProperty('temperature');
  });

  it('honours a configured reasoning effort', () => {
    expect(buildOpenAiParams(input, 'gpt-6-luna', 'low')).toMatchObject({ reasoning_effort: 'low' });
  });

  it('keeps temperature and omits reasoning_effort for legacy gpt-4 models', () => {
    const p = buildOpenAiParams(input, 'gpt-4o-mini') as Record<string, unknown>;
    expect(p.temperature).toBe(0.2);
    expect(p).not.toHaveProperty('reasoning_effort');
  });

  it('omits the token cap when none is requested', () => {
    expect(buildOpenAiParams({ messages: [] }, 'gpt-6.1-terra')).not.toHaveProperty('max_completion_tokens');
  });
});
