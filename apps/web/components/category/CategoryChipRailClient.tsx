'use client';

import { useSearchParams } from 'next/navigation';

import { CategoryChipRail, type CategoryChipRailSubcategory } from './CategoryChipRail';

/**
 * Chip rail that carries the shopper's brand/price/sort refinements across a
 * subcategory switch. Reads the query string, so on a cached category page it
 * renders in the browser; the server sends the plain CategoryChipRail as its
 * Suspense fallback, which is identical when the URL has no query.
 */
export function CategoryChipRailClient(props: {
  categorySlug: string;
  subcategories: CategoryChipRailSubcategory[];
  activeSub: string | null;
}) {
  const searchParams = useSearchParams();
  const params = new URLSearchParams(searchParams.toString());
  params.delete('subcategory');
  params.delete('page');
  return <CategoryChipRail {...props} query={params.toString()} />;
}
