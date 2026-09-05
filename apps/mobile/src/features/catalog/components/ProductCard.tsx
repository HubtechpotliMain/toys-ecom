import { memo, useCallback } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { CardView, SearchView } from '@repo/types';
import { AppImage, Badge, Price, Pressable, Rating, Text, colors, radius, space } from '@/core/ui';
import { formatAgeRange } from '@/core/utils/age';

export type ProductCardData = CardView | SearchView;

interface ProductCardProps {
  product: ProductCardData;
  width: number;
  /** Wishlist state and toggle are injected so the list re-renders only when they change. */
  wishlisted?: boolean;
  onToggleWishlist?: (product: ProductCardData) => void;
  onPress?: (product: ProductCardData) => void;
  priority?: 'low' | 'normal' | 'high';
}

function flagBadge(p: ProductCardData): { label: string; tone: 'highlight' | 'brand' | 'premium' | 'info' } | null {
  const f = p.flags as Record<string, boolean | undefined> | undefined;
  if (!f) return null;
  if (f['bestSeller']) return { label: 'Bestseller', tone: 'highlight' };
  if (f['newArrival']) return { label: 'New', tone: 'brand' };
  if (f['trending']) return { label: 'Trending', tone: 'info' };
  if (f['featured']) return { label: 'Featured', tone: 'premium' };
  return null;
}

/**
 * Grid/rail card. Memoised on primitive-ish props; all callbacks are stable
 * from the parent so FlashList recycling never re-renders untouched cards.
 */
export const ProductCard = memo(
  function ProductCard({ product, width, wishlisted = false, onToggleWishlist, onPress, priority = 'normal' }: ProductCardProps) {
    const open = useCallback(() => {
      if (onPress) onPress(product);
      else router.push({ pathname: '/products/[slug]', params: { slug: product.slug } });
    }, [onPress, product]);

    const badge = flagBadge(product);
    const age = 'ageMin' in product ? formatAgeRange(product.ageMin, product.ageMax) : null;
    const outOfStock = !product.inStock;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${product.name}${product.brand ? `, by ${product.brand.name}` : ''}${outOfStock ? ', out of stock' : ''}`}
        accessibilityHint="Opens product details"
        onPress={open}
        scaleTo={0.98}
        style={{ width, gap: space[2] }}
      >
        <View>
          <AppImage kind="card" thumbnail={product.thumbnail} url={product.thumbnailUrl} width={width} aspectRatio={1} radius={radius.card} priority={priority} recyclingKey={product.id} />
          {badge ? <Badge label={badge.label} tone={badge.tone} style={{ position: 'absolute', top: space[2], left: space[2] }} /> : null}
          {outOfStock ? (
            <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(255,255,255,0.55)', borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' }}>
              <Badge label="Out of stock" tone="neutral" />
            </View>
          ) : null}
          {onToggleWishlist ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
              accessibilityState={{ selected: wishlisted }}
              onPress={() => onToggleWishlist(product)}
              haptic="light"
              style={{ position: 'absolute', top: space[1], right: space[1], width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name={wishlisted ? 'heart' : 'heart-outline'} size={20} color={wishlisted ? colors.error : colors.text} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ gap: 2 }}>
          {product.brand ? (
            <Text variant="tiny" color={colors.textMuted} numberOfLines={1}>
              {product.brand.name.toUpperCase()}
            </Text>
          ) : null}
          <Text variant="productName" numberOfLines={2}>
            {product.name}
          </Text>
          <Price sellingPrice={product.pricing.sellingPrice} compareAtPrice={product.pricing.compareAtPrice ?? product.pricing.mrp} size="sm" />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Rating value={product.averageRating} count={product.reviewCount} />
            {age ? (
              <Text variant="tiny" color={colors.textMuted}>
                {age}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  },
  (a, b) => a.product.id === b.product.id && a.wishlisted === b.wishlisted && a.width === b.width && a.product.inStock === b.product.inStock && a.product.pricing.sellingPrice === b.product.pricing.sellingPrice && a.onToggleWishlist === b.onToggleWishlist && a.onPress === b.onPress,
);
