import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ListingScreen, filtersFromParams } from '@/features/catalog/ListingScreen';
import { useProducts } from '@/features/catalog/hooks';
import type { ProductListFilters } from '@/core/api/types';

export default function ProductsRoute() {
  const params = useLocalSearchParams<Record<string, string>>();
  const [filters, setFilters] = useState<ProductListFilters>(() => filtersFromParams(params));
  const query = useProducts(filters);
  const title = filters.featured ? 'Featured' : filters.sort === 'newest' ? 'New arrivals' : filters.sort === 'popular' ? 'Trending' : 'All toys';
  return (
    <ListingScreen
      title={title}
      filters={filters}
      onFiltersChange={(next) => setFilters({ ...next, featured: filters.featured, category: filters.category, dimension: filters.dimension })}
      source={{ products: query.products, total: query.total, isLoading: query.isLoading, isError: query.isError, error: query.error, refetch: query.refetch, fetchNextPage: query.fetchNextPage, hasNextPage: query.hasNextPage, isFetchingNextPage: query.isFetchingNextPage }}
      screenName="products"
    />
  );
}
