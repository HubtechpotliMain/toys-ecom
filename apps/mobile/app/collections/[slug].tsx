import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ListingScreen } from '@/features/catalog/ListingScreen';
import { useCollection } from '@/features/catalog/hooks';
import { webUrlFor } from '@/core/linking/routes';
import type { ProductListFilters } from '@/core/api/types';

/** Collections are curated and ordered by merchandisers; no client-side sort/filter. */
export default function CollectionRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const s = String(slug ?? '');
  const query = useCollection(s);
  const [filters, setFilters] = useState<ProductListFilters>({});
  return (
    <ListingScreen
      title={query.data?.name ?? 'Collection'}
      subtitle={query.data?.description ?? undefined}
      filters={filters}
      onFiltersChange={setFilters}
      source={{ products: query.data?.products ?? [], total: query.data?.products.length, isLoading: query.isLoading, isError: query.isError, error: query.error, refetch: query.refetch, hasNextPage: false }}
      shareUrl={webUrlFor('collection', s)}
      screenName="collection"
      toolbar={false}
    />
  );
}
