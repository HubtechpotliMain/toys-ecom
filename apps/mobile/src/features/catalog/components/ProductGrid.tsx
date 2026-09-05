import { memo, useCallback, useMemo, type ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, View, useWindowDimensions } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import type { SearchView, CardView } from '@repo/types';
import { EmptyState, ErrorState, ProductCardSkeleton, Text, colors, space } from '@/core/ui';
import { useToggleWishlist, useWishlist } from '@/features/wishlist/hooks';
import { useAuthStore } from '@/features/auth/store';
import { router } from 'expo-router';
import { ProductCard, type ProductCardData } from './ProductCard';

interface ProductGridProps {
  products: (SearchView | CardView)[];
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  onRetry?: () => void;
  onEndReached?: () => void;
  hasMore?: boolean;
  isFetchingMore?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  header?: ReactElement | null;
  emptyTitle?: string;
  emptyMessage?: string;
  onProductPress?: (p: ProductCardData) => void;
  contentPadding?: number;
  /** Total count hint shown in a11y announcements and the header line. */
  total?: number;
}

export const GRID_GAP = space[3];
export const GRID_PADDING = space[4];

export function useGridColumnWidth(columns = 2, padding = GRID_PADDING, gap = GRID_GAP) {
  const { width } = useWindowDimensions();
  return Math.floor((width - padding * 2 - gap * (columns - 1)) / columns);
}

/**
 * Two-column virtualised product grid. Stable ids, no inline object props on
 * rows, wishlist state resolved once per render (a Set), and pagination
 * triggered at 60% of the remaining distance.
 */
export const ProductGrid = memo(function ProductGrid({
  products,
  isLoading,
  isError,
  error,
  onRetry,
  onEndReached,
  hasMore,
  isFetchingMore,
  onRefresh,
  refreshing = false,
  header,
  emptyTitle = 'No products found',
  emptyMessage = 'Try changing the filters or search for something else.',
  onProductPress,
  total,
}: ProductGridProps) {
  const columns = 2;
  const cardWidth = useGridColumnWidth(columns);
  const { data: wishlist } = useWishlist();
  const toggle = useToggleWishlist();
  const authStatus = useAuthStore((s) => s.status);

  const wishlistByVariant = useMemo(() => new Map((wishlist ?? []).map((i) => [i.card?.id ?? i.variantId, i])), [wishlist]);

  const onToggleWishlist = useCallback(
    (p: ProductCardData) => {
      const existing = wishlistByVariant.get(p.id);
      if (existing) {
        toggle.mutate({ variantId: existing.variantId, itemId: existing.id, productId: p.id });
        return;
      }
      // Cards do not carry a variant id; the PDP does. Route there for a first save.
      if (authStatus === 'restoring') return;
      router.push({ pathname: '/products/[slug]', params: { slug: p.slug, wish: '1' } });
    },
    [authStatus, toggle, wishlistByVariant],
  );

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<SearchView | CardView>) => (
      <View style={{ paddingLeft: index % columns === 0 ? 0 : GRID_GAP / 2, paddingRight: index % columns === columns - 1 ? 0 : GRID_GAP / 2, paddingBottom: space[5] }}>
        <ProductCard product={item} width={cardWidth} wishlisted={wishlistByVariant.has(item.id)} onToggleWishlist={onToggleWishlist} onPress={onProductPress} priority={index < 4 ? 'high' : 'normal'} />
      </View>
    ),
    [cardWidth, onProductPress, onToggleWishlist, wishlistByVariant],
  );

  const keyExtractor = useCallback((item: SearchView | CardView) => item.id, []);

  if (isLoading && products.length === 0) {
    return (
      <View style={{ padding: GRID_PADDING }}>
        {header}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <ProductCardSkeleton key={i} width={cardWidth} />
          ))}
        </View>
      </View>
    );
  }
  if (isError && products.length === 0) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <ErrorState error={error} onRetry={onRetry} />
      </View>
    );
  }

  return (
    <FlashList
      data={products}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      numColumns={columns}
      contentContainerStyle={{ paddingHorizontal: GRID_PADDING, paddingBottom: space[12] }}
      ListHeaderComponent={
        <View>
          {header}
          {typeof total === 'number' && products.length > 0 ? (
            <Text variant="bodySm" color={colors.textMuted} style={{ paddingBottom: space[3] }} accessibilityLiveRegion="polite">
              {total} {total === 1 ? 'product' : 'products'}
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={<EmptyState title={emptyTitle} message={emptyMessage} icon="search-outline" action={onRetry ? { label: 'Refresh', onPress: onRetry } : undefined} />}
      ListFooterComponent={
        isFetchingMore ? (
          <View style={{ paddingVertical: space[6] }}>
            <ActivityIndicator color={colors.brand} accessibilityLabel="Loading more products" />
          </View>
        ) : hasMore === false && products.length > 0 ? (
          <Text variant="bodySm" color={colors.textMuted} align="center" style={{ paddingVertical: space[6] }}>
            {"You've seen everything"}
          </Text>
        ) : null
      }
      onEndReached={hasMore ? onEndReached : undefined}
      onEndReachedThreshold={0.6}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} /> : undefined}
      drawDistance={600}
      removeClippedSubviews
      keyboardShouldPersistTaps="handled"
      accessibilityRole="list"
    />
  );
});
