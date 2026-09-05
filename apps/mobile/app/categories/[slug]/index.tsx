import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Chip, space } from '@/core/ui';
import { ListingScreen, filtersFromParams } from '@/features/catalog/ListingScreen';
import { useCategoryProducts } from '@/features/catalog/hooks';
import { webUrlFor } from '@/core/linking/routes';
import type { ProductListFilters } from '@/core/api/types';

export default function CategoryRoute() {
  const params = useLocalSearchParams<{ slug: string; sort?: string; brand?: string; subcategory?: string; age?: string }>();
  const slug = String(params.slug ?? '');
  const [filters, setFilters] = useState<ProductListFilters>(() => filtersFromParams(params));
  const query = useCategoryProducts(slug, filters);
  const category = query.category;

  const subHeader = useMemo(() => {
    const subs = category?.subcategories ?? [];
    if (!subs.length) return null;
    return (
      <FlatList
        horizontal
        data={subs}
        keyExtractor={(s) => s.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space[2], paddingBottom: space[3] }}
        renderItem={({ item }) => <Chip label={item.name} selected={filters.subcategory === item.slug} onPress={() => router.push({ pathname: '/categories/[slug]/[sub]', params: { slug, sub: item.slug } })} accessibilityLabel={`${item.name} subcategory`} />}
      />
    );
  }, [category?.subcategories, filters.subcategory, slug]);

  return (
    <ListingScreen
      title={category?.name ?? 'Category'}
      subtitle={category?.description ?? undefined}
      filters={filters}
      onFiltersChange={setFilters}
      source={{ products: query.products, total: query.total, isLoading: query.isLoading, isError: query.isError, error: query.error, refetch: query.refetch, fetchNextPage: query.fetchNextPage, hasNextPage: query.hasNextPage, isFetchingNextPage: query.isFetchingNextPage }}
      subcategories={category?.subcategories}
      header={<View>{subHeader}</View>}
      shareUrl={webUrlFor('category', slug)}
      screenName="category"
    />
  );
}
