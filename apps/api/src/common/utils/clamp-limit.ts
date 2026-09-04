/**
 * Bounds a caller-supplied `limit`.
 *
 * The global ValidationPipe cannot help on routes that take a primitive
 * `@Query('limit')` — there is no DTO metadata to whitelist, so `PaginationQueryDto`'s
 * `@Max(100)` never applies. Several `@Public()` routes passed that raw value
 * straight into `.limit()`, which made
 * `GET /v1/reviews/featured?limit=100000000` an unauthenticated full-table sort
 * across a two-way join.
 *
 * Anything unparseable falls back to the default rather than to zero or NaN, so
 * a malformed query still returns a sensible page instead of an empty one.
 */
export function clampLimit(value: unknown, fallback = 20, max = 100): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  const floored = Math.floor(n);
  if (floored < 1) return fallback;
  return Math.min(floored, max);
}

/**
 * Bounds a caller-supplied `page`.
 *
 * `PaginationQueryDto` capped `limit` but left `page` unbounded, so
 * `?page=100000&limit=100` became `OFFSET 9,999,900` — Postgres materialises and
 * discards ten million rows, and with no ordering index it sorts them first.
 */
export function clampPage(value: unknown, max = 1000): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 1;
  const floored = Math.floor(n);
  if (floored < 1) return 1;
  return Math.min(floored, max);
}
