import { createHash } from 'node:crypto';
import { foldDevanagariDigits } from './devanagari';

/** Longest query the engine will see. Longer input is truncated, never rejected. */
export const MAX_QUERY_LENGTH = 100;
/** Words beyond this are dropped — a 40-word paste is not a product search. */
export const MAX_QUERY_TOKENS = 16;

/**
 * Canonical form of a shopper's query, shared by the engine, the Postgres
 * fallback, the cache key and analytics, so "RC  Cars", "rc cars" and
 * "rc+cars" are one query everywhere.
 *
 * - NFKC folds full-width digits and compatibility characters.
 * - `+` is what HTML forms send for a space; the production logs carried
 *   "rc+cars" and "board+games" as separate zero-result queries.
 * - Curly quotes/dashes become ASCII; punctuation that is meaningful in a
 *   product name (`:` in 1:24, `.`, `-`, `/`, `&`, `'`) survives, everything
 *   else becomes a space.
 * - Combining marks (`\p{M}`) are part of the word in Indian scripts: the
 *   vowel signs and nukta of गाड़ी are marks, and dropping them left "ग ड",
 *   which matched nothing and hid every Hindi-script search from analytics.
 *   Zero-width joiners carry no meaning for search and are removed;
 *   Devanagari digits become ASCII so "५ साल" is an age like "5 saal".
 */
export function normalizeQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const folded = foldDevanagariDigits(raw.normalize('NFKC'))
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, '-')
    // "1,000" is one number. Read as "1 000" the budget in "1,000 tak" became ₹0.
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    // "8+" is an age ("toys 8+"), not a form-encoded space: keep a plus that
    // directly follows a number and ends the word. Every other plus is a space.
    .replace(/(\d)\+(?=\s|$)/g, '$1')
    .replace(/\+/g, ' ')
    .replace(//g, '+')
    // A zero-width SPACE separates words; joiners and the BOM are invisible noise.
    .replace(/​/g, ' ')
    .replace(/[‌‍﻿]/g, '')
    // A mark belongs to the letter before it. One with no letter to sit on
    // (the variation selector of an emoji, a keycap, a stray accent) is noise.
    .replace(/(^|[^\p{L}\p{M}])\p{M}+/gu, '$1')
    // Control characters, then anything that is not a letter, a mark, a
    // number, or one of the few punctuation marks product names contain.
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    // "₹" stays: it is how a shopper marks a budget ("₹500 gift"); engines treat it as a separator.
    .replace(/[^\p{L}\p{M}\p{N}\s:.\-/&'°×+₹]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = folded.split(' ').filter(Boolean).slice(0, MAX_QUERY_TOKENS);
  // Cut by whole characters: slicing UTF-16 units can leave half of an emoji or an astral letter.
  return Array.from(tokens.join(' ')).slice(0, MAX_QUERY_LENGTH).join('').trim();
}

/** Lower-cased, de-punctuated words of a normalised query. */
export function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s/&]+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, ''))
    .filter(Boolean);
}

/**
 * Model numbers, SKUs and scale ratios ("1:24", "x5", "rc-450"): anything
 * mixing digits with letters or separators. Typo tolerance and spelling
 * correction both stay off these — "x5" is not a misspelling of "x6".
 */
export function isIdentifierLike(token: string): boolean {
  return /\d/.test(token) && (/[a-z]/i.test(token) || /[:.\-/]/.test(token));
}

/**
 * Queries that are not a shopper looking for something: the schema.org
 * SearchAction template crawlers request verbatim (`{search_term_string}`
 * accounted for 19 logged searches), and single characters typed before the
 * old dropdown fired a full search.
 */
export function isJunkQuery(query: string): boolean {
  if (!query) return true;
  if (/[{}]/.test(query)) return true;
  // Marks count: "का" is two keystrokes and a real word; a bare "क" is not a search.
  return query.replace(/[^\p{L}\p{M}\p{N}]/gu, '').length < 2;
}

/**
 * Stable, bounded cache key. The old key was `query:filters` lower-cased and
 * cut at 200 characters, so two long queries sharing a prefix collided, and
 * lower-casing the JSON also folded case-sensitive filter values together.
 */
export function hashKey(parts: unknown): string {
  return createHash('sha1').update(JSON.stringify(parts)).digest('base64url').slice(0, 27);
}
