import { describe, expect, it } from 'vitest';
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  SEARCH_KEYWORDS_INVALID_MESSAGE,
  UpsertSearchMetaDto,
  normalizeKeywordList,
} from '../src/modules/pim/dto/pim-write.dto';

/**
 * Search keywords (Product Details → "Search keywords") lifecycle.
 * Storage: product_search_meta.keywords (jsonb string[]), one row per product.
 */

async function validateDto(input: unknown) {
  const dto = plainToInstance(UpsertSearchMetaDto, input as object);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return { dto, errors, messages: errors.flatMap((e) => Object.values(e.constraints ?? {})) };
}

describe('normalizeKeywordList', () => {
  it('leaves undefined alone (partial update semantics) and clears with []', () => {
    expect(normalizeKeywordList(undefined)).toBeUndefined();
    expect(normalizeKeywordList([])).toEqual([]);
  });

  it('trims, collapses inner whitespace, drops blanks and case-insensitive repeats, keeps order', () => {
    expect(normalizeKeywordList([' RC Car ', 'Remote   Control Car', '', '   ', 'rc car', 'Kids RC Car'])).toEqual([
      'RC Car',
      'Remote Control Car',
      'Kids RC Car',
    ]);
  });

  it('passes Hindi, emoji and punctuation through untouched', () => {
    expect(normalizeKeywordList(['खिलौना', 'बच्चों की गाड़ी', 'toy-car 🚗', "kid's car"])).toEqual([
      'खिलौना',
      'बच्चों की गाड़ी',
      'toy-car 🚗',
      "kid's car",
    ]);
  });
});

describe('UpsertSearchMetaDto', () => {
  it('accepts a normal comma-split list', async () => {
    const { errors } = await validateDto({ keywords: ['RC Car', 'Remote Control Car', 'Kids RC Car'] });
    expect(errors).toEqual([]);
  });

  it('accepts an empty list (clearing every keyword must persist)', async () => {
    const { errors } = await validateDto({ keywords: [] });
    expect(errors).toEqual([]);
  });

  it('rejects wrong types with the concise field message, never a SQL/driver text', async () => {
    for (const bad of [{ keywords: 'RC Car' }, { keywords: [1, 2] }, { keywords: [null] }, { keywords: { a: 1 } }]) {
      const { messages } = await validateDto(bad);
      expect(messages).toContain(SEARCH_KEYWORDS_INVALID_MESSAGE);
      expect(messages.join(' ')).not.toMatch(/insert|update|jsonb|product_search_meta/i);
    }
  });

  it('rejects an over-long keyword and an over-long list with actionable messages', async () => {
    const long = await validateDto({ keywords: ['x'.repeat(101)] });
    expect(long.messages.join(' ')).toMatch(/100 characters or fewer/);
    const many = await validateDto({ keywords: Array.from({ length: 201 }, (_, i) => `k${i}`) });
    expect(many.messages.join(' ')).toMatch(/At most 200/);
  });

  it('rejects unknown fields (no mass assignment into product_search_meta)', async () => {
    const { errors } = await validateDto({ keywords: ['a'], productId: 'other-product' });
    expect(errors.some((e) => e.property === 'productId')).toBe(true);
  });

  it('bounds boost', async () => {
    expect((await validateDto({ boost: 1000 })).errors.length).toBeGreaterThan(0);
    expect((await validateDto({ boost: 5 })).errors).toEqual([]);
  });
});
