import { describe, expect, it } from 'vitest';
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  SEO_META_DESCRIPTION_MAX,
  SEO_META_TITLE_MAX,
  UpsertSeoDto,
} from '../src/modules/pim/dto/pim-write.dto';

/**
 * Google & Search step. Limits mirror the storefront's rendering limits
 * (apps/web/lib/seo-engine.ts MAX_TITLE_LENGTH / MAX_DESCRIPTION_LENGTH) so a
 * value that saves is the value that is served — no silent truncation.
 */

async function run(input: unknown) {
  const dto = plainToInstance(UpsertSeoDto, input as object);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return { dto, messages: errors.flatMap((e) => Object.values(e.constraints ?? {})) };
}

const full = {
  metaTitle: 'Electric Kids Ride On Car — Khilona Junction',
  metaDescription: 'Battery-powered ride-on car for kids aged 3–8 with remote control, LED lights and music. Free shipping across India.',
  focusKeyword: 'kids ride on car',
  canonicalUrl: '/products/electric-kids-ride-on-car',
  ogTitle: 'Electric Kids Ride On Car',
  ogDescription: 'Battery-powered ride-on car for kids.',
  robots: 'index,follow',
  twitterCard: 'summary_large_image',
};

describe('UpsertSeoDto', () => {
  it('accepts a complete, valid SEO pack unchanged', async () => {
    const { dto, messages } = await run(full);
    expect(messages).toEqual([]);
    expect(dto).toMatchObject(full);
  });

  it('accepts a partial body (only the fields sent are validated)', async () => {
    expect((await run({ metaTitle: 'Only the title' })).messages).toEqual([]);
    expect((await run({})).messages).toEqual([]);
  });

  it('stores blank strings as null rather than empty text', async () => {
    const { dto, messages } = await run({ metaTitle: '   ', canonicalUrl: '', twitterCard: '', robots: '' });
    expect(messages).toEqual([]);
    expect(dto.metaTitle).toBeNull();
    expect(dto.canonicalUrl).toBeNull();
    expect(dto.twitterCard).toBeNull();
    expect(dto.robots).toBeNull();
  });

  it('rejects an over-long meta title / description with the exact limit in the message', async () => {
    const t = await run({ metaTitle: 'x'.repeat(SEO_META_TITLE_MAX + 1) });
    expect(t.messages).toContain(`Meta title must be ${SEO_META_TITLE_MAX} characters or fewer`);
    const d = await run({ metaDescription: 'x'.repeat(SEO_META_DESCRIPTION_MAX + 1) });
    expect(d.messages).toContain(`Meta description must be ${SEO_META_DESCRIPTION_MAX} characters or fewer`);
    expect((await run({ metaTitle: 'x'.repeat(SEO_META_TITLE_MAX) })).messages).toEqual([]);
  });

  it('canonical accepts absolute http(s) URLs and site paths, rejects everything else', async () => {
    expect((await run({ canonicalUrl: 'https://khilonajunction.com/products/x' })).messages).toEqual([]);
    expect((await run({ canonicalUrl: '/products/x' })).messages).toEqual([]);
    for (const bad of ['products/x', 'ftp://x', 'javascript:alert(1)', '//evil.example/x', 'not a url']) {
      const { messages } = await run({ canonicalUrl: bad });
      expect(messages.join(' ')).toMatch(/Canonical URL must be/);
    }
  });

  it('twitter card and robots only accept the values the storefront understands', async () => {
    expect((await run({ twitterCard: 'summary' })).messages).toEqual([]);
    expect((await run({ twitterCard: 'player' })).messages.join(' ')).toMatch(/Twitter card must be/);
    expect((await run({ robots: 'Index, Follow' })).dto.robots).toBe('index,follow');
    expect((await run({ robots: 'all' })).messages).toEqual([]);
    expect((await run({ robots: 'max-snippet:-1' })).messages.join(' ')).toMatch(/Robots must be one of/);
  });

  it('never lets a product be de-indexed through this endpoint', async () => {
    const { dto, messages } = await run({ robots: 'noindex, nofollow' });
    expect(messages).toEqual([]);
    expect(dto.robots).toBe('index,follow');
  });

  it('rejects unknown fields (no writes to seoScore / approvedBy via the body)', async () => {
    const dto = plainToInstance(UpsertSeoDto, { metaTitle: 'x', seoScore: 100, approvedBy: 'me' });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map((e) => e.property).sort()).toEqual(['approvedBy', 'seoScore']);
  });
});
