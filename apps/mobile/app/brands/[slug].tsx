import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppImage, Text, colors, radius, space } from '@/core/ui';
import { ListingScreen } from '@/features/catalog/ListingScreen';
import { useBrand, useProducts } from '@/features/catalog/hooks';
import { webUrlFor } from '@/core/linking/routes';
import type { ProductListFilters } from '@/core/api/types';

/** Brand page: header from /brands/:slug, products paged through /products?brand=. */
export default function BrandRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const brandSlug = String(slug ?? '');
  const brand = useBrand(brandSlug);
  const [filters, setFilters] = useState<ProductListFilters>({ brand: brandSlug });
  const query = useProducts(filters, Boolean(brandSlug));
  const products = query.products.length ? query.products : (brand.data?.products ?? []);

  return (
    <ListingScreen
      title={brand.data?.name ?? 'Brand'}
      filters={filters}
      onFiltersChange={(next) => setFilters({ ...next, brand: brandSlug })}
      source={{ products, total: query.total, isLoading: query.isLoading && brand.isLoading, isError: query.isError && brand.isError, error: query.error ?? brand.error, refetch: () => Promise.all([query.refetch(), brand.refetch()]), fetchNextPage: query.fetchNextPage, hasNextPage: query.hasNextPage, isFetchingNextPage: query.isFetchingNextPage }}
      header={
        brand.data ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingBottom: space[3] }}>
            {brand.data.logoUrl ? <AppImage kind="raw" url={brand.data.logoUrl} width={56} height={56} contentFit="contain" radius={radius.md} backgroundColor={colors.surfaceSubtle} /> : null}
            {brand.data.description ? (
              <Text variant="bodySm" color={colors.textSecondary} style={{ flex: 1 }} numberOfLines={3}>
                {brand.data.description}
              </Text>
            ) : null}
          </View>
        ) : null
      }
      shareUrl={webUrlFor('brand', brandSlug)}
      screenName="brand"
    />
  );
}
