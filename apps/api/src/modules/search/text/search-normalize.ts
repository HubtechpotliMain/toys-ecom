import { createHash } from 'node:crypto';

/** Longest query the engine will see. Longer input is truncated, never rejected. */
export const MAX_QUERY_LENGTH = 100;
/** Words beyond this are dropped — a 40-word paste is not a product search. */
export const MAX_QUERY_TOKENS = 10;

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
 */
export function normalizeQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const folded = raw
    .normalize('NFKC')
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/\+/g, ' ')
    // Control characters, then anything that is not a letter, number, or one
    // of the few punctuation marks product names actually contain.
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[^\p{L}\p{N}\s:.\-/&'°×]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = folded.split(' ').filter(Boolean).slice(0, MAX_QUERY_TOKENS);
  return tokens.join(' ').slice(0, MAX_QUERY_LENGTH).trim();
}

/** Lower-cased, de-punctuated words of a normalised query. */
export function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s/&]+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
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
  return query.replace(/[^\p{L}\p{N}]/gu, '').length < 2;
}

/**
 * Stable, bounded cache key. The old key was `query:filters` lower-cased and
 * cut at 200 characters, so two long queries sharing a prefix collided, and
 * lower-casing the JSON also folded case-sensitive filter values together.
 */
export function hashKey(parts: unknown): string {
  return createHash('sha1').update(JSON.stringify(parts)).digest('base64url').slice(0, 27);
}
