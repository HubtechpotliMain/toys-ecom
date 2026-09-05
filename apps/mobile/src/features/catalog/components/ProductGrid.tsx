import { memo, useCallback, useMemo, useRef, type ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, View, useWindowDimensions } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import type { SearchView, CardView } from '@repo/types';
import { EmptyState, ErrorState, ProductCardSkeleton, Text, colors, space, toast } from '@/core/ui';
import { useToggleWishlist, useWishlist } from '@/features/wishlist/hooks';
import { useAuthStore } from '@/features/auth/store';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { errorMessage } from '@/core/api/errors';
import { catalogApi } from '../api';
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
  const qc = useQueryClient();
  const resolving = useRef(new Set<string>());

  const wishlistByProduct = useMemo(() => new Map((wishlist ?? []).map((i) => [i.card?.id ?? i.variantId, i])), [wishlist]);

  /**
   * Cards carry no variant id (the API's card view is product-level), so a
   * first save resolves the product's default variant from the (cached) PDP
   * payload and adds it in place — the shopper never leaves the list.
   */
  const onToggleWishlist = useCallback(
    (p: ProductCardData) => {
      const existing = wishlistByProduct.get(p.id);
      if (existing) {
        toggle.mutate({ variantId: existing.variantId, itemId: existing.id, productId: p.id });
        return;
      }
      if (authStatus === 'restoring' || resolving.current.has(p.id)) return;
      resolving.current.add(p.id);
      qc.fetchQuery({ queryKey: qk.product.detail(p.slug), queryFn: ({ signal }) => catalogApi.product(p.slug, signal), staleTime: STALE.medium })
        .then((pdp) => {
          const variants = pdp.product.variants ?? [];
          const v = variants.find((x) => x.isDefault && x.inventory.inStock) ?? variants.find((x) => x.inventory.inStock) ?? variants.find((x) => x.isDefault) ?? variants[0];
          if (!v) throw new Error('No variant');
          toggle.mutate({ variantId: v.id, productId: p.id });
        })
        .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't save this toy right now.")))
        .finally(() => resolving.current.delete(p.id));
    },
    [authStatus, qc, toggle, wishlistByProduct],
  );

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<SearchView | CardView>) => (
      <View style={{ paddingLeft: index % columns === 0 ? 0 : GRID_GAP / 2, paddingRight: index % columns === columns - 1 ? 0 : GRID_GAP / 2, paddingBottom: space[5] }}>
        <ProductCard product={item} width={cardWidth} wishlisted={wishlistByProduct.has(item.id)} onToggleWishlist={onToggleWishlist} onPress={onProductPress} priority={index < 4 ? 'high' : 'normal'} />
      </View>
    ),
    [cardWidth, onProductPress, onToggleWishlist, wishlistByProduct],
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
