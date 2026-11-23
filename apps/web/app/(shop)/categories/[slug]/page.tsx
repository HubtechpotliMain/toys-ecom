import type { Metadata } from 'next';
import { CategoryPageView, categoryPageMetadata } from '@/components/category/CategoryPageView';

/**
 * `/categories/{slug}` with no filter, sort or page parameter: the cached page.
 *
 * This is the URL shoppers land on and the one search engines index, so it is
 * the one that must be fast and cacheable. It never reads the query string,
 * which lets ISR store it and the CDN serve it.
 *
 * A request that carries a rendering parameter (sort, filters, page) is
 * rewritten by middleware to `/category-filtered/{slug}`, which renders on
 * demand. The public URL does not change.
 *
 * The earlier design was the other way round: this URL was dynamic and
 * middleware rewrote query-less requests to a cached copy. Next matches a
 * rewritten request's ORIGINAL path against the cached route's pattern, finds
 * no match, and does not treat it as cacheable, so every category page was
 * served `private, no-store` (measured live and on `next start`, 24 Nov 2026).
 * The cached page must therefore live at the public path itself.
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

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  return CategoryPageView({ slug, searchParams: {} });
}
