import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Text, colors, space } from '@/core/ui';
import { ListingScreen, filtersFromParams } from '@/features/catalog/ListingScreen';
import { useDiscoveryProducts } from '@/features/catalog/hooks';
import { env } from '@/core/config/env';
import type { ProductListFilters } from '@/core/api/types';

/** Discovery landings: /explore/age/3-5-years, /explore/budget/under-299, interests, occasions… */
export default function ExploreRoute() {
  const params = useLocalSearchParams<{ type: string; slug: string }>();
  const type = String(params.type ?? '');
  const slug = String(params.slug ?? '');
  const [filters, setFilters] = useState<ProductListFilters>(() => filtersFromParams(params));
  const { landing, ...query } = useDiscoveryProducts(type, slug, filters);
  const dim = landing.data?.dimension;
  return (
    <ListingScreen
      title={dim?.name ?? 'Explore'}
      filters={filters}
      onFiltersChange={setFilters}
      source={{ products: query.products.length ? query.products : (landing.data?.products ?? []), total: query.total || landing.data?.meta.total, isLoading: query.isLoading && landing.isLoading, isError: query.isError && landing.isError, error: query.error ?? landing.error, refetch: () => Promise.all([query.refetch(), landing.refetch()]), fetchNextPage: query.fetchNextPage, hasNextPage: query.hasNextPage, isFetchingNextPage: query.isFetchingNextPage }}
      header={
        dim?.description ? (
          <View style={{ paddingBottom: space[3] }}>
            <Text variant="bodySm" color={colors.textSecondary} numberOfLines={3}>
              {dim.description}
            </Text>
          </View>
        ) : null
      }
      shareUrl={`${env.webUrl}/explore/${type}/${slug}`}
      screenName="explore"
    />
  );
}
