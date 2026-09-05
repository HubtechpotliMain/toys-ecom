import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, View, useWindowDimensions, type ViewToken } from 'react-native';
import { router } from 'expo-router';
import type { BannerItemDto, BannerSlotDto } from '@repo/types';
import { AppImage, Pressable, Text, colors, radius, space } from '@/core/ui';
import { catalogApi } from '@/features/catalog/api';
import { openIncomingUrl } from '@/core/linking/handler';
import { env } from '@/core/config/env';

const AUTO_MS = 5000;

function bannerTarget(item: BannerItemDto): string | null {
  const link = item.button1Link ?? item.linkUrl;
  if (!link) return null;
  return /^https?:\/\//i.test(link) ? link : `${env.webUrl}${link.startsWith('/') ? '' : '/'}${link}`;
}

/**
 * Hero banner slot. Uses the mobile image when the CMS provides one, tracks
 * impressions once per item per session, and opens the banner's link through
 * the same allowlist as deep links (so a CMS link can never reach checkout).
 */
export const BannerCarousel = memo(function BannerCarousel({ slot }: { slot: BannerSlotDto }) {
  const { width } = useWindowDimensions();
  const items = slot.items.filter((i) => i.status === 'active' || !i.status);
  const listRef = useRef<FlatList<BannerItemDto>>(null);
  const [index, setIndex] = useState(0);
  const seen = useRef(new Set<string>());
  const bannerWidth = width - space[4] * 2;
  const bannerHeight = Math.round(bannerWidth * 0.56);

  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => {
      const next = (index + 1) % items.length;
      listRef.current?.scrollToIndex({ index: next, animated: true });
    }, AUTO_MS);
    return () => clearInterval(t);
  }, [index, items.length]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken<BannerItemDto>[] }) => {
    const first = viewableItems[0];
    if (!first || first.index == null) return;
    setIndex(first.index);
    if (!seen.current.has(first.item.id)) {
      seen.current.add(first.item.id);
      void catalogApi.bannerEvent(first.item.id, 'impression');
    }
  }).current;

  const onPress = useCallback((item: BannerItemDto) => {
    void catalogApi.bannerEvent(item.id, 'click');
    const target = bannerTarget(item);
    if (!target) return;
    if (!openIncomingUrl(target, 'link')) router.push({ pathname: '/products' });
  }, []);

  if (!items.length) return null;

  return (
    <View style={{ gap: space[2] }}>
      <FlatList
        ref={listRef}
        data={items}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(i) => i.id}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => (
          <View style={{ width, paddingHorizontal: space[4] }}>
            <Pressable accessibilityRole="button" accessibilityLabel={item.title ?? `Banner ${i + 1}`} accessibilityHint={item.button1Text ?? 'Opens offer'} onPress={() => onPress(item)} scaleTo={0.99}>
              <AppImage kind="raw" url={item.mobileImageUrl ?? item.tabletImageUrl ?? item.desktopImageUrl} width={bannerWidth} height={bannerHeight} radius={radius.xl} priority={i === 0 ? 'high' : 'low'} recyclingKey={item.id} />
              {item.title || item.subtitle ? (
                <View style={{ position: 'absolute', left: space[4], right: space[4], bottom: space[4], gap: 2 }}>
                  {item.badge ? (
                    <View style={{ alignSelf: 'flex-start', backgroundColor: colors.highlight, borderRadius: 999, paddingHorizontal: space[2], paddingVertical: 2 }}>
                      <Text variant="tiny" weight="bold">
                        {item.badge}
                      </Text>
                    </View>
                  ) : null}
                  {item.title ? (
                    <Text variant="headingLg" color={item.textColor ?? colors.textInverse} numberOfLines={2} style={{ textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6 }}>
                      {item.title}
                    </Text>
                  ) : null}
                  {item.subtitle ? (
                    <Text variant="bodySm" color={item.textColor ?? colors.textInverse} numberOfLines={2} style={{ textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6 }}>
                      {item.subtitle}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          </View>
        )}
      />
      {items.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityRole="tablist" accessibilityLabel={`Banner ${index + 1} of ${items.length}`}>
          {items.map((it, i) => (
            <View key={it.id} style={{ width: i === index ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? colors.brand : colors.border }} />
          ))}
        </View>
      ) : null}
    </View>
  );
});
