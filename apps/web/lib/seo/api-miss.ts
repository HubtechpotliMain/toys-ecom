import { ApiClientError } from '@/lib/api-client';

/**
 * True only when the API has definitively said "this does not exist": a 4xx
 * other than 408 (timeout) and 429 (rate limit).
 *
 * Everything else — a 429 while a crawler bursts through the site, a 5xx, a
 * network error — is transient. A page that answers a transient failure with
 * `notFound()` or "Page Not Found" metadata gets that response cached by ISR
 * and served, noindexed, for a page that is live. Callers must rethrow instead
 * so ISR keeps the last good render (the 2026-10-30 product-page incident).
 */
export function isDefinitiveApiMiss(err: unknown): boolean {
  // During `next build` the API may be unreachable and a throw would fail the
  // deploy. Prerendered pages keep the previous behaviour there; the stricter
  // rule applies to every runtime render and revalidation.
  if (process.env.NEXT_PHASE === 'phase-production-build') return true;
  if (!(err instanceof ApiClientError)) return false;
  const status = err.status;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}
