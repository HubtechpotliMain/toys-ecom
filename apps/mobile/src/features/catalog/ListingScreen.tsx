import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View , Share } from 'react-native';
import type { SearchView, CardView } from '@repo/types';
import { Header, Screen } from '@/core/ui/Screen';
import { IconButton, Text, colors, space, type SheetHandle } from '@/core/ui';
import type { BrandEntity, ProductListFilters, SubcategoryEntity } from '@/core/api/types';
import { ProductGrid } from './components/ProductGrid';
import { FilterSheet, SortSheet } from './components/FilterSheet';
import { ListingToolbar } from './components/ListingToolbar';
import { useBrands } from './hooks';
import { analytics } from '@/core/analytics/analytics';

export interface ListingSource {
  products: (SearchView | CardView)[];
  total?: number;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch: () => unknown;
  fetchNextPage?: () => unknown;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  isRefetching?: boolean;
}

interface ListingScreenProps {
  title: string;
  subtitle?: string;
  filters: ProductListFilters;
  onFiltersChange: (next: ProductListFilters) => void;
  source: ListingSource;
  subcategories?: SubcategoryEntity[];
  header?: React.ReactElement | null;
  shareUrl?: string;
  screenName: string;
  /** Hide filter/sort (rails with a fixed order, e.g. collections). */
  toolbar?: boolean;
}

/**
 * One listing screen for every product surface: category, subcategory,
 * brand, collection, discovery landing and /products. Filters live in the
 * URL-ish state of the caller so back navigation restores them.
 */
export const ListingScreen = memo(function ListingScreen({ title, subtitle, filters, onFiltersChange, source, subcategories, header, shareUrl, screenName, toolbar = true }: ListingScreenProps) {
  const filterSheet = useRef<SheetHandle>(null);
  const sortSheet = useRef<SheetHandle>(null);
  const brands = useBrands();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    analytics.screen(screenName, { slug: title.slice(0, 60) });
  }, [screenName, title]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await source.refetch();
    } finally {
      setRefreshing(false);
    }
  }, [source]);

  const onEndReached = useCallback(() => {
    if (source.hasNextPage && !source.isFetchingNextPage) void source.fetchNextPage?.();
  }, [source]);

  const gridHeader = useMemo(
    () => (
      <View style={{ paddingTop: space[3] }}>
        {header}
        {toolbar ? <ListingToolbar filters={filters} onOpenFilters={() => filterSheet.current?.present()} onOpenSort={() => sortSheet.current?.present()} /> : null}
      </View>
    ),
    [filters, header, toolbar],
  );

  return (
    <Screen>
      <Header
        title={title}
        subtitle={subtitle ?? (source.total ? `${source.total} products` : undefined)}
        right={shareUrl ? <IconButton name="share-social-outline" accessibilityLabel={`Share ${title}`} onPress={() => void Share.share({ message: `${title} on Khilona Junction: ${shareUrl}`, url: shareUrl })} /> : null}
      />
      <ProductGrid
        products={source.products}
        isLoading={source.isLoading}
        isError={source.isError}
        error={source.error}
        onRetry={() => void source.refetch()}
        onEndReached={onEndReached}
        hasMore={source.hasNextPage}
        isFetchingMore={source.isFetchingNextPage}
        onRefresh={onRefresh}
        refreshing={refreshing}
        header={gridHeader}
        total={source.total}
      />
      {toolbar ? (
        <>
          <FilterSheet ref={filterSheet} value={filters} onApply={onFiltersChange} brands={brands.data as BrandEntity[] | undefined} subcategories={subcategories} />
          <SortSheet ref={sortSheet} value={filters.sort} onChange={(sort) => onFiltersChange({ ...filters, sort })} />
        </>
      ) : null}
      {source.products.length === 0 && !source.isLoading && !source.isError ? null : (
        <Text accessibilityElementsHidden style={{ height: 0, color: colors.background }} />
      )}
    </Screen>
  );
});

/** Parses expo-router search params into typed listing filters. */
export function filtersFromParams(params: Record<string, string | string[] | undefined>): ProductListFilters {
  const get = (k: string) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const num = (k: string) => {
    const v = Number(get(k));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const sort = get('sort');
  const discount = get('discount');
  return {
    sort: sort === 'newest' || sort === 'popular' || sort === 'price_asc' || sort === 'price_desc' ? sort : undefined,
    brand: get('brand') || undefined,
    minPrice: num('minPrice'),
    maxPrice: num('maxPrice'),
    age: get('age') || undefined,
    discount: discount === '10' || discount === '20' || discount === '30' || discount === '40' || discount === '40plus' ? discount : undefined,
    inStock: get('inStock') === 'true' ? true : undefined,
    subcategory: get('subcategory') || undefined,
    category: get('category') || undefined,
    featured: get('featured') || undefined,
    dimension: get('dimension') || undefined,
    q: get('q') || undefined,
  };
}
