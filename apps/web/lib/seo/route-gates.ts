import { notFound } from 'next/navigation';
import { catalogApi, discoveryApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { followLegacyRedirect } from '@/lib/seo/legacy-redirect';

/**
 * Existence gates for catalogue detail routes.
 *
 * A `loading.tsx` wraps its page in Suspense and flushes the shell with HTTP
 * 200 before the page runs, so a `notFound()` or redirect raised inside the
 * page can no longer change the status (soft 404). A sibling `layout.tsx`
 * renders outside that boundary, so these gates run there: an unknown slug
 * answers 404 (or follows a recorded slug redirect) before anything streams.
 *
 * Only an explicit API 404 means "not found". Any other failure (a 429 from
 * the API's per-IP limit while a crawler bursts through the catalogue, a 5xx,
 * a network error) is rethrown: before streaming that is a real 5xx a crawler
 * retries, and during ISR revalidation it keeps the last good page cached.
 * Passing it through used to let the page render a "not found" that ISR then
 * cached with HTTP 200 and noindex for a live product.
 */
export async function gateProduct(slug: string): Promise<void> {
  try {
    const res = await catalogApi.getProduct(slug);
    if (res.data?.product) return;
  } catch (err) {
    if (!(err instanceof ApiClientError && err.status === 404)) throw err;
    await followLegacyRedirect(`/products/${slug}`);
  }
  notFound();
}

/** Dimension types served by /explore/[type]/[slug]. */
export const EXPLORE_TYPES = ['age', 'interest', 'occasion', 'budget', 'trending'] as const;

export async function gateExploreLanding(type: string, slug: string): Promise<void> {
  if (!EXPLORE_TYPES.includes(type as (typeof EXPLORE_TYPES)[number])) notFound();
  try {
    const res = await discoveryApi.getLanding(type, slug);
    if (res.data?.dimension) return;
  } catch (err) {
    if (!(err instanceof ApiClientError && err.status === 404)) throw err;
  }
  notFound();
}

export async function gateCategory(slug: string): Promise<void> {
  try {
    const res = await catalogApi.getCategory(slug);
    if (res.data) return;
  } catch (err) {
    if (!(err instanceof ApiClientError && err.status === 404)) throw err;
    await followLegacyRedirect(`/categories/${slug}`);
  }
  notFound();
}
