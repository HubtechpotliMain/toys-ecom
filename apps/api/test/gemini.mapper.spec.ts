import { describe, expect, it } from 'vitest';
import {
  buildGeminiGenerateParams,
  mapMessagesToGemini,
} from '../src/modules/ai/providers/gemini.mapper';

describe('Gemini message mapper', () => {
  it('maps system messages to systemInstruction', () => {
    const mapped = mapMessagesToGemini([
      { role: 'system', content: 'You are a toy copywriter.' },
      { role: 'user', content: 'Write a product title.' },
    ]);

    expect(mapped.systemInstruction).toBe('You are a toy copywriter.');
    expect(mapped.contents).toEqual([
      { role: 'user', parts: [{ text: 'Write a product title.' }] },
    ]);
  });

  it('maps assistant messages to model role and merges consecutive same-role turns', () => {
    const mapped = mapMessagesToGemini([
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there' },
      { role: 'user', content: 'Need a toy description' },
      { role: 'user', content: 'For ages 5+' },
    ]);

    expect(mapped.contents).toEqual([
      { role: 'user', parts: [{ text: 'Hello' }] },
      { role: 'model', parts: [{ text: 'Hi there' }] },
      {
        role: 'user',
        parts: [{ text: 'Need a toy description' }, { text: 'For ages 5+' }],
      },
    ]);
  });

  it('builds generate params with json response format and generation config', () => {
    const params = buildGeminiGenerateParams(
      {
        messages: [
          { role: 'system', content: 'Return JSON only.' },
          { role: 'user', content: 'Generate SEO meta.' },
        ],
        temperature: 0.2,
        maxTokens: 512,
        responseFormat: 'json',
      },
      'gemini-3.6-flash',
    );

    expect(params.model).toBe('gemini-3.6-flash');
    expect(params.config).toEqual({
      systemInstruction: 'Return JSON only.',
      temperature: 0.2,
      // Floor raised so Gemini thinking cannot truncate short JSON answers.
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingBudget: 0 },
    });
  });

  it('remaps OpenAI model ids to the Gemini default', () => {
    const params = buildGeminiGenerateParams(
      {
        messages: [{ role: 'user', content: 'Generate SEO meta.' }],
        model: 'gpt-4o-mini',
        responseFormat: 'json',
      },
      'gemini-3.6-flash',
    );
    expect(params.model).toBe('gemini-3.6-flash');
  });
});
