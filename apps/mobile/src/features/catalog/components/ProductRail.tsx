import { memo, useCallback } from 'react';
import { FlatList, View } from 'react-native';
import type { CardView, SearchView } from '@repo/types';
import { SectionHeader, ProductCardSkeleton, space } from '@/core/ui';
import { ProductCard, type ProductCardData } from './ProductCard';

interface ProductRailProps {
  title: string;
  subtitle?: string;
  products: (CardView | SearchView)[] | undefined;
  loading?: boolean;
  onSeeAll?: () => void;
  cardWidth?: number;
}

/** Horizontal product rail. Hidden entirely when the source returns nothing. */
export const ProductRail = memo(function ProductRail({ title, subtitle, products, loading, onSeeAll, cardWidth = 160 }: ProductRailProps) {
  const renderItem = useCallback(({ item, index }: { item: ProductCardData; index: number }) => <ProductCard product={item} width={cardWidth} priority={index < 3 ? 'high' : 'low'} />, [cardWidth]);
  const keyExtractor = useCallback((item: ProductCardData) => item.id, []);

  if (!loading && (!products || products.length === 0)) return null;
  return (
    <View>
      <SectionHeader title={title} subtitle={subtitle} action={onSeeAll ? { label: 'See all', onPress: onSeeAll } : undefined} />
      {loading && !products?.length ? (
        <View style={{ flexDirection: 'row', gap: space[3], paddingHorizontal: space[4] }}>
          {[0, 1, 2].map((i) => (
            <ProductCardSkeleton key={i} width={cardWidth} />
          ))}
        </View>
      ) : (
        <FlatList
          horizontal
          data={products}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: space[4], gap: space[3] }}
          initialNumToRender={3}
          maxToRenderPerBatch={4}
          windowSize={3}
          removeClippedSubviews
          snapToInterval={cardWidth + space[3]}
          decelerationRate="fast"
          accessibilityRole="list"
        />
      )}
    </View>
  );
});
