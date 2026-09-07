/**
 * Pure helpers for the wizard's "Google & Search" step and the search-keyword
 * field. Kept free of React so they can be unit-tested with `node --test`.
 *
 * Why this exists (Sept 2026 audit): the wizard hydrated meta title /
 * description from the product query's top level, but the admin product read
 * returns the assembled view where SEO lives under `product.seo`. Every
 * refetch therefore reset the title to "" (counter showed 0/60 while the
 * preview fell back to the product name), and a keyword list that had been
 * emptied was never sent at all.
 */

import { normalizeStringArray } from '@/lib/normalize-string-array';

export const SEO_META_TITLE_MAX = 60;
export const SEO_META_DESCRIPTION_MAX = 160;
export const SEO_GOOGLE_TITLE_MIN = 30;
export const SEO_GOOGLE_DESCRIPTION_MIN = 70;
export const SEO_ROBOTS_DEFAULT = 'index,follow';
export const SEO_TWITTER_CARD_DEFAULT = 'summary_large_image';
export const SEO_TWITTER_CARDS = ['summary_large_image', 'summary'] as const;

export interface SeoFormFields {
  metaTitle: string;
  metaDescription: string;
  focusKeyword: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  robots: string;
  twitterCard: string;
}

export interface ProductViewSeo {
  metaTitle?: string | null;
  metaDescription?: string | null;
  focusKeyword?: string | null;
  canonicalUrl?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  robots?: string | null;
  twitterCard?: string | null;
}

/** Form values for the SEO step from the server's `product.seo` block (null → defaults). */
export function seoFieldsFromProductView(seo: ProductViewSeo | null | undefined): SeoFormFields {
  return {
    metaTitle: seo?.metaTitle ?? '',
    metaDescription: seo?.metaDescription ?? '',
    focusKeyword: seo?.focusKeyword ?? '',
    canonicalUrl: seo?.canonicalUrl ?? '',
    ogTitle: seo?.ogTitle ?? '',
    ogDescription: seo?.ogDescription ?? '',
    robots: seo?.robots ?? SEO_ROBOTS_DEFAULT,
    twitterCard: seo?.twitterCard ?? SEO_TWITTER_CARD_DEFAULT,
  };
}

/** Request body for `PUT /pim/products/:id/seo` — blanks become null (unset). */
export function seoPayloadFromFields(f: SeoFormFields) {
  const nul = (v: string) => (v.trim() ? v.trim() : null);
  return {
    metaTitle: nul(f.metaTitle),
    metaDescription: nul(f.metaDescription),
    focusKeyword: nul(f.focusKeyword),
    canonicalUrl: nul(f.canonicalUrl),
    ogTitle: nul(f.ogTitle),
    ogDescription: nul(f.ogDescription),
    robots: nul(f.robots),
    twitterCard: nul(f.twitterCard),
  };
}

const CANONICAL_RE = /^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/i;

/**
 * Client-side mirror of the API's UpsertSeoDto rules so the operator gets the
 * message before a round-trip. Returns the first problem, or null when valid.
 */
export function validateSeoFields(f: SeoFormFields): string | null {
  if (f.metaTitle.trim().length > SEO_META_TITLE_MAX) {
    return `Meta title must be ${SEO_META_TITLE_MAX} characters or fewer.`;
  }
  if (f.metaDescription.trim().length > SEO_META_DESCRIPTION_MAX) {
    return `Meta description must be ${SEO_META_DESCRIPTION_MAX} characters or fewer.`;
  }
  if (f.focusKeyword.trim().length > 160) return 'Focus keyword must be 160 characters or fewer.';
  const canonical = f.canonicalUrl.trim();
  if (canonical && !CANONICAL_RE.test(canonical)) {
    return 'Canonical URL must be an http(s) URL or a path starting with /.';
  }
  if (f.ogTitle.trim().length > 255) return 'OG title must be 255 characters or fewer.';
  if (f.ogDescription.trim().length > 500) return 'OG description must be 500 characters or fewer.';
  const card = f.twitterCard.trim();
  if (card && !(SEO_TWITTER_CARDS as readonly string[]).includes(card)) {
    return 'Twitter card must be summary or summary_large_image.';
  }
  return null;
}

/**
 * Why the "Google channel" indicator is a warning. Mirrors the rule the UI
 * has always used (title 30–60, description ≥ 70) but says which part fails.
 */
export function googleChannelStatus(f: Pick<SeoFormFields, 'metaTitle' | 'metaDescription'>): {
  ok: boolean;
  reason: string | null;
} {
  const title = f.metaTitle.trim().length;
  const desc = f.metaDescription.trim().length;
  const problems: string[] = [];
  if (title === 0) problems.push('meta title is empty');
  else if (title < SEO_GOOGLE_TITLE_MIN) problems.push(`meta title is under ${SEO_GOOGLE_TITLE_MIN} characters`);
  else if (title > SEO_META_TITLE_MAX) problems.push(`meta title is over ${SEO_META_TITLE_MAX} characters`);
  if (desc === 0) problems.push('meta description is empty');
  else if (desc < SEO_GOOGLE_DESCRIPTION_MIN) {
    problems.push(`meta description is under ${SEO_GOOGLE_DESCRIPTION_MIN} characters`);
  }
  return { ok: problems.length === 0, reason: problems.length ? problems.join('; ') : null };
}

/** Comma-separated input → clean list (trim, drop blanks, case-insensitive dedupe, keep order). */
export function parseKeywordInput(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(',')) {
    const v = part.replace(/\s+/g, ' ').trim();
    if (!v) continue;
    const key = v.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

/** Server list → the input's text value. Safe for malformed JSONB shapes. */
export function keywordInputFromList(keywords: unknown): string {
  return normalizeStringArray(keywords).join(', ');
}
