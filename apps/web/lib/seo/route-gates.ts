import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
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
 * Only an explicit API 404 is acted on. Any other failure is left to the page,
 * which already decides how to degrade, so a transient API error cannot turn
 * a live product into a 404 here.
 */
export async function gateProduct(slug: string): Promise<void> {
  try {
    const res = await catalogApi.getProduct(slug);
    if (res.data?.product) return;
  } catch (err) {
    if (!(err instanceof ApiClientError && err.status === 404)) return;
    await followLegacyRedirect(`/products/${slug}`);
  }
  notFound();
}

export async function gateCategory(slug: string): Promise<void> {
  try {
    const res = await catalogApi.getCategory(slug);
    if (res.data) return;
  } catch (err) {
    if (!(err instanceof ApiClientError && err.status === 404)) return;
    await followLegacyRedirect(`/categories/${slug}`);
  }
  notFound();
}
