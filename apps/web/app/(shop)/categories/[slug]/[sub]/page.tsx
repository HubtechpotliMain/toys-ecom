import type { Metadata } from 'next';
import {
  CategoryPageView,
  categoryPageMetadata,
  type SearchParams,
} from '@/components/category/CategoryPageView';

/**
 * Subcategory listing — `/categories/{category}/{subcategory}`.
 *
 * A subcategory ("Diecast Toys → Rally Cars") is what a shopper actually
 * searches for, so it is a first-class URL with its own H1, title, canonical
 * and breadcrumb rather than a `?subcategory=` refinement of the parent. The
 * old query form 301s here (see legacySubcategoryTarget).
 */
export const revalidate = 300;

interface SubcategoryPageProps {
  params: Promise<{ slug: string; sub: string }>;
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata({ params, searchParams }: SubcategoryPageProps): Promise<Metadata> {
  const [{ slug, sub }, sp] = await Promise.all([params, searchParams]);
  return categoryPageMetadata({ slug, subSlug: sub, searchParams: sp });
}

export default async function SubcategoryPage({ params, searchParams }: SubcategoryPageProps) {
  const [{ slug, sub }, sp] = await Promise.all([params, searchParams]);
  return CategoryPageView({ slug, subSlug: sub, searchParams: sp });
}
