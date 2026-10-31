import type { Metadata } from 'next';
import { CategoryPageView, categoryPageMetadata } from '@/components/category/CategoryPageView';

/**
 * Cached render of `/categories/{slug}` with no query string.
 *
 * The public route reads `searchParams` (sort, filters, page), which makes
 * every request a fresh server render and API round-trip: no CDN cache, slow
 * first byte, and crawl bursts that trip the API's per-IP throttle. The
 * unfiltered page is by far the most visited and the one search engines index,
 * so middleware rewrites query-less requests here. This route never reads the
 * query string, so ISR can cache it. Direct requests to /category-isr/* are
 * answered 404 by middleware, so it never becomes a second URL for a category.
 */
export const revalidate = 300;
export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  return [];
}
export const dynamicParams = true;

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return categoryPageMetadata({ slug, searchParams: {} });
}

export default async function CachedCategoryPage({ params }: Props) {
  const { slug } = await params;
  return CategoryPageView({ slug, searchParams: {} });
}
