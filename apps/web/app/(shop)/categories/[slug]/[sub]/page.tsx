import type { Metadata } from 'next';
import { CategoryPageView, categoryPageMetadata } from '@/components/category/CategoryPageView';

/**
 * Subcategory listing, `/categories/{category}/{subcategory}`, with no filter,
 * sort or page parameter: the cached page. See ../page.tsx for why the cached
 * page lives at the public path and filtered views are rewritten elsewhere.
 *
 * A subcategory ("Diecast Toys → Rally Cars") is what a shopper actually
 * searches for, so it is a first-class URL with its own H1, title, canonical
 * and breadcrumb rather than a `?subcategory=` refinement of the parent. The
 * old query form 308s here in middleware.
 */
export const revalidate = 300;
export async function generateStaticParams(): Promise<Array<{ slug: string; sub: string }>> {
  return [];
}
export const dynamicParams = true;

interface Props {
  params: Promise<{ slug: string; sub: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, sub } = await params;
  return categoryPageMetadata({ slug, subSlug: sub, searchParams: {} });
}

export default async function SubcategoryPage({ params }: Props) {
  const { slug, sub } = await params;
  return CategoryPageView({ slug, subSlug: sub, searchParams: {} });
}
