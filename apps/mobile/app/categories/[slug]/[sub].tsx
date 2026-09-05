import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ListingScreen, filtersFromParams } from '@/features/catalog/ListingScreen';
import { useCategoryProducts } from '@/features/catalog/hooks';
import { webUrlFor } from '@/core/linking/routes';
import type { ProductListFilters } from '@/core/api/types';

export default function SubcategoryRoute() {
  const params = useLocalSearchParams<{ slug: string; sub: string }>();
  const slug = String(params.slug ?? '');
  const sub = String(params.sub ?? '');
  const [filters, setFilters] = useState<ProductListFilters>(() => ({ ...filtersFromParams(params), subcategory: sub }));
  const query = useCategoryProducts(slug, filters);
  const subName = query.category?.subcategories.find((s) => s.slug === sub)?.name;

  return (
    <ListingScreen
      title={subName ?? query.category?.name ?? 'Category'}
      subtitle={query.category?.name && subName ? query.category.name : undefined}
      filters={filters}
      onFiltersChange={(next) => setFilters({ ...next, subcategory: next.subcategory ?? sub })}
      source={{ products: query.products, total: query.total, isLoading: query.isLoading, isError: query.isError, error: query.error, refetch: query.refetch, fetchNextPage: query.fetchNextPage, hasNextPage: query.hasNextPage, isFetchingNextPage: query.isFetchingNextPage }}
      shareUrl={webUrlFor('category', slug, sub)}
      screenName="subcategory"
    />
  );
}
