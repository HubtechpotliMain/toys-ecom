import { memo, useCallback, useRef, useState } from 'react';
import { FlatList, View, useWindowDimensions, type ViewToken } from 'react-native';
import type { ProductMedia } from '@repo/types';
import { AppImage, Pressable, Text, colors, radius, space } from '@/core/ui';

interface GalleryProps {
  media: ProductMedia[];
  productName: string;
}

const IMAGE_ROLES = new Set(['thumbnail', 'primary', 'gallery', 'lifestyle', 'hover', '360', 'packaging']);

/**
 * Paged full-width gallery with a thumbnail strip. The main image asks for
 * the `medium`/`large` rendition (or avif/webp when the DAM has it); the
 * thumbnails ask for 150px. Off-screen pages stay lazy (windowSize 2).
 */
export const Gallery = memo(function Gallery({ media, productName }: GalleryProps) {
  const { width } = useWindowDimensions();
  const images = media.filter((m) => m.url && IMAGE_ROLES.has(String(m.role)));
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<ProductMedia>>(null);
  const height = Math.round(width * 1.0);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken<ProductMedia>[] }) => {
    const first = viewableItems[0];
    if (first?.index != null) setIndex(first.index);
  }).current;

  const goTo = useCallback((i: number) => {
    listRef.current?.scrollToIndex({ index: i, animated: true });
    setIndex(i);
  }, []);

  if (!images.length) {
    return <View style={{ width, height, backgroundColor: colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="No image available" />;
  }

  return (
    <View>
      <FlatList
        ref={listRef}
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(m) => m.id}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        windowSize={2}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        renderItem={({ item, index: i }) => (
          <AppImage kind="media" variants={item.variants} url={item.url} blurHash={item.blurHash} width={width} height={height} radius={0} contentFit="contain" backgroundColor={colors.surface} priority={i === 0 ? 'high' : 'low'} preferModern accessibilityLabel={item.alt ?? `${productName}, image ${i + 1} of ${images.length}`} recyclingKey={item.id} />
        )}
      />
      {images.length > 1 ? (
        <View style={{ position: 'absolute', right: space[3], top: space[3], backgroundColor: 'rgba(26,26,26,0.6)', borderRadius: radius.full, paddingHorizontal: space[2], paddingVertical: 2 }} accessibilityLiveRegion="polite">
          <Text variant="tiny" color={colors.textInverse} weight="semibold">
            {index + 1}/{images.length}
          </Text>
        </View>
      ) : null}
      {images.length > 1 ? (
        <FlatList
          horizontal
          data={images}
          keyExtractor={(m) => `t-${m.id}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: space[4], paddingVertical: space[3], gap: space[2] }}
          renderItem={({ item, index: i }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Show image ${i + 1}`} accessibilityState={{ selected: i === index }} onPress={() => goTo(i)} style={{ borderWidth: 2, borderColor: i === index ? colors.brand : colors.border, borderRadius: radius.md, padding: 2 }}>
              <AppImage kind="media" variants={item.variants} url={item.url} blurHash={item.blurHash} width={56} height={56} radius={radius.sm} recyclingKey={`thumb-${item.id}`} />
            </Pressable>
          )}
        />
      ) : null}
    </View>
  );
});
