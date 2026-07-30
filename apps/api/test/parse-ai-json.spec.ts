import { describe, expect, it } from 'vitest';
import {
  extractJsonPayload,
  normalizeSeoMetaFields,
  parseAiJson,
} from '../src/modules/ai/gateway/parse-ai-json';

describe('parseAiJson', () => {
  it('parses clean JSON', () => {
    expect(parseAiJson('{"meta_title":"A","meta_description":"B"}')).toEqual({
      meta_title: 'A',
      meta_description: 'B',
    });
  });

  it('strips markdown fences', () => {
    const raw = '```json\n{"meta_title":"Blocks Set","meta_description":"Buy now"}\n```';
    expect(parseAiJson(raw)).toEqual({
      meta_title: 'Blocks Set',
      meta_description: 'Buy now',
    });
  });

  it('extracts JSON embedded in prose', () => {
    const raw = 'Here you go:\n{"meta_title":"Toy","meta_description":"Fun toy"}\nThanks!';
    expect(extractJsonPayload(raw)).toContain('"meta_title"');
    expect(parseAiJson(raw)).toEqual({
      meta_title: 'Toy',
      meta_description: 'Fun toy',
    });
  });

  it('normalizes camelCase SEO keys', () => {
    expect(
      normalizeSeoMetaFields({
        metaTitle: 'Title',
        metaDescription: 'Desc',
      }),
    ).toEqual({ meta_title: 'Title', meta_description: 'Desc' });
  });

  it('repairs truncated JSON objects cut mid-string', () => {
    const repaired = parseAiJson<{ meta_title: string; meta_description?: string }>(
      '{ "meta_title": "Wooden Train Set India", "meta_description": "Buy wooden',
    );
    expect(repaired.meta_title).toBe('Wooden Train Set India');
    expect(repaired.meta_description).toBe('Buy wooden');
  });
});
