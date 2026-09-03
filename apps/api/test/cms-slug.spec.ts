import { describe, expect, it } from 'vitest';
import { ConflictException } from '@nestjs/common';
import {
  allocateSlug,
  isUniqueViolation,
  normalizeSlug,
  withSlugConflict,
} from '../src/modules/cms/cms-slug.util';

describe('normalizeSlug', () => {
  it('lowercases, hyphenates and strips punctuation', () => {
    expect(normalizeSlug('Rakhi Sale at Khilona Junction!')).toBe(
      'rakhi-sale-at-khilona-junction',
    );
  });

  it('collapses runs of separators and trims them', () => {
    expect(normalizeSlug('  Privacy   Policy  ')).toBe('privacy-policy');
  });

  it('falls back rather than producing an empty slug', () => {
    expect(normalizeSlug('!!!', 'page')).toBe('page');
    expect(normalizeSlug(null, 'policy')).toBe('policy');
  });
});

describe('allocateSlug', () => {
  it('uses the plain slug when nothing owns it', async () => {
    const slug = await allocateSlug('Shipping Policy', async () => false);
    expect(slug).toBe('shipping-policy');
  });

  it('appends a readable counter instead of a timestamp on collision', async () => {
    // The old behaviour produced `new-page-1786936473154`, which is neither
    // readable nor useful for SEO.
    const taken = new Set(['about']);
    expect(await allocateSlug('About', async (c) => taken.has(c))).toBe('about-2');

    taken.add('about-2');
    expect(await allocateSlug('About', async (c) => taken.has(c))).toBe('about-3');
  });

  it('never returns a slug containing a timestamp', async () => {
    const taken = new Set(['news']);
    const slug = await allocateSlug('News', async (c) => taken.has(c));
    expect(slug).not.toMatch(/\d{10,}/);
  });

  it('gives up with a 409 rather than looping forever', async () => {
    await expect(
      allocateSlug('Taken', async () => true, { maxAttempts: 3 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('isUniqueViolation', () => {
  it('detects a direct Postgres unique violation', () => {
    expect(isUniqueViolation({ code: '23505' })).toBe(true);
  });

  it('detects one wrapped in a driver error cause', () => {
    expect(isUniqueViolation({ cause: { code: '23505' } })).toBe(true);
  });

  it('ignores unrelated errors', () => {
    expect(isUniqueViolation({ code: '23503' })).toBe(false);
    expect(isUniqueViolation(new Error('nope'))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});

describe('withSlugConflict', () => {
  it('passes results through untouched', async () => {
    await expect(withSlugConflict(async () => 'ok')).resolves.toBe('ok');
  });

  it('turns a unique violation into a 409 the editor can display', async () => {
    // Previously this surfaced as an unhandled 500, so the UI could only say
    // "something went wrong" for a duplicate slug.
    await expect(
      withSlugConflict(async () => {
        throw { code: '23505' };
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('leaves other failures alone', async () => {
    const boom = new Error('db down');
    await expect(withSlugConflict(async () => { throw boom; })).rejects.toBe(boom);
  });
});
