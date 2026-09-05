import { useCallback, useEffect } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { WishlistItem } from '@repo/types';
import { AppImage, Badge, Button, EmptyState, ErrorState, Price, Pressable, ProductCardSkeleton, Text, colors, radius, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useMoveWishlistToCart, useToggleWishlist, useWishlist } from '@/features/wishlist/hooks';
import { analytics } from '@/core/analytics/analytics';

export default function WishlistRoute() {
  const wishlist = useWishlist();
  const toggle = useToggleWishlist();
  const move = useMoveWishlistToCart();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - space[4] * 2 - space[3]) / 2);

  useEffect(() => analytics.screen('wishlist'), []);

  const renderItem = useCallback(
    ({ item, index }: { item: WishlistItem; index: number }) => (
      <View style={{ width: cardWidth, marginLeft: index % 2 === 1 ? space[3] : 0, marginBottom: space[5], gap: space[2] }}>
        <Pressable accessibilityRole="button" accessibilityLabel={item.card.name} onPress={() => router.push({ pathname: '/products/[slug]', params: { slug: item.card.slug } })}>
          <AppImage kind="card" thumbnail={item.card.thumbnail} url={item.card.thumbnailUrl} width={cardWidth} radius={radius.card} recyclingKey={item.id} />
          {!item.card.inStock ? <Badge label="Out of stock" tone="neutral" style={{ position: 'absolute', top: space[2], left: space[2] }} /> : item.lowStock ? <Badge label="Low stock" tone="warning" style={{ position: 'absolute', top: space[2], left: space[2] }} /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.card.name} from wishlist`} onPress={() => toggle.mutate({ variantId: item.variantId, itemId: item.id, productId: item.card.id })} style={{ position: 'absolute', top: space[1], right: space[1], width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="heart" size={20} color={colors.error} />
          </Pressable>
        </Pressable>
        <Text variant="productName" numberOfLines={2}>
          {item.card.name}
        </Text>
        <Price sellingPrice={item.card.pricing.sellingPrice} compareAtPrice={item.card.pricing.compareAtPrice} size="sm" />
        <Button title="Move to cart" size="sm" variant="outline" fullWidth onPress={() => move.mutate({ itemId: item.id })} disabled={!item.card.inStock} />
      </View>
    ),
    [cardWidth, move, toggle],
  );

  return (
    <Screen>
      <Header title="Wishlist" subtitle={wishlist.data?.length ? `${wishlist.data.length} saved` : undefined} />
      {wishlist.isLoading ? (
        <View style={{ padding: space[4], flexDirection: 'row', gap: space[3] }}>
          <ProductCardSkeleton width={cardWidth} />
          <ProductCardSkeleton width={cardWidth} />
        </View>
      ) : wishlist.isError ? (
        <ErrorState error={wishlist.error} onRetry={() => void wishlist.refetch()} />
      ) : (
        <FlashList
          data={wishlist.data ?? []}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          numColumns={2}
          contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[4] }}
          ListEmptyComponent={<EmptyState title="Nothing saved yet" message="Tap the heart on any toy to keep it here." icon="heart-outline" action={{ label: 'Browse toys', onPress: () => router.push('/(tabs)') }} />}
        />
      )}
    </Screen>
  );
}
