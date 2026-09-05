import { memo } from 'react';
import { FlatList, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import type { AgeGroupDto, ContentSectionDto, FeaturedReview, ShopByCategoryPayload } from '@repo/types';
import { AppImage, Card, Pressable, SectionHeader, StarRow, Text, colors, radius, space } from '@/core/ui';
import type { BrandEntity, CollectionEntity } from '@/core/api/types';
import { openIncomingUrl } from '@/core/linking/handler';
import { env } from '@/core/config/env';

export const ShopByCategory = memo(function ShopByCategory({ payload, fallback }: { payload: ShopByCategoryPayload | null; fallback: { id: string; name: string; slug: string; imageUrl: string | null }[] }) {
  const categories = payload?.enabled === false ? [] : payload?.categories?.length ? payload.categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, imageUrl: c.image })) : fallback;
  const { width } = useWindowDimensions();
  const columns = 3;
  const tile = Math.floor((width - space[4] * 2 - space[3] * (columns - 1)) / columns);
  if (!categories.length) return null;
  return (
    <View>
      <SectionHeader title={payload?.heading ?? 'Shop by category'} subtitle={payload?.subtitle ?? undefined} action={{ label: 'All', onPress: () => router.push('/(tabs)/categories') }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3], paddingHorizontal: space[4] }}>
        {categories.slice(0, payload?.maxCategories ?? 9).map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${c.name} category`} onPress={() => router.push({ pathname: '/categories/[slug]', params: { slug: c.slug } })} style={{ width: tile, alignItems: 'center', gap: space[2] }}>
            <AppImage kind="raw" url={c.imageUrl} width={tile} aspectRatio={1} radius={radius.xl} backgroundColor={colors.highlightSoft} recyclingKey={c.id} />
            <Text variant="bodySm" weight="semibold" align="center" numberOfLines={2}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
});

export const ShopByAge = memo(function ShopByAge({ groups }: { groups: AgeGroupDto[] | undefined }) {
  const active = (groups ?? []).filter((g) => g.isActive !== false);
  if (!active.length) return null;
  return (
    <View>
      <SectionHeader title="Shop by age" subtitle="Picked for every stage of play" />
      <FlatList
        horizontal
        data={active}
        keyExtractor={(g) => g.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space[4], gap: space[3] }}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`Toys for ${item.name}`} onPress={() => router.push({ pathname: '/explore/[type]/[slug]', params: { type: 'age', slug: item.slug } })} style={{ width: 120, gap: space[2] }}>
            <AppImage kind="raw" url={item.mobileImageUrl ?? item.imageUrl} width={120} aspectRatio={1} radius={radius.xl} backgroundColor={colors.wonder[50]} recyclingKey={item.id} />
            <Text variant="bodySm" weight="semibold" numberOfLines={1}>
              {item.name}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
});

export const CollectionsRow = memo(function CollectionsRow({ collections }: { collections: CollectionEntity[] }) {
  if (!collections.length) return null;
  return (
    <View>
      <SectionHeader title="Collections" action={{ label: 'See all', onPress: () => router.push('/collections') }} />
      <FlatList
        horizontal
        data={collections.slice(0, 10)}
        keyExtractor={(c) => c.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space[4], gap: space[3] }}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} collection`} onPress={() => router.push({ pathname: '/collections/[slug]', params: { slug: item.slug } })} style={{ width: 220 }}>
            <AppImage kind="raw" url={item.imageUrl} width={220} height={120} radius={radius.xl} backgroundColor={colors.trust} recyclingKey={item.id} />
            <View style={{ position: 'absolute', left: space[3], bottom: space[3], right: space[3] }}>
              <Text variant="headingSm" color={colors.textInverse} numberOfLines={2} style={{ textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 }}>
                {item.name}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
});

export type BrandStripItem = Pick<BrandEntity, 'id' | 'name' | 'slug' | 'logoUrl'>;

export const BrandStrip = memo(function BrandStrip({ brands, heading }: { brands: BrandStripItem[]; heading?: string | null }) {
  const withLogo = brands.filter((b) => b.logoUrl);
  if (!withLogo.length) return null;
  return (
    <View>
      <SectionHeader title={heading ?? 'Trusted brands'} action={{ label: 'See all', onPress: () => router.push('/brands') }} />
      <FlatList
        horizontal
        data={withLogo.slice(0, 16)}
        keyExtractor={(b) => b.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space[4], gap: space[3] }}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} brand`} onPress={() => router.push({ pathname: '/brands/[slug]', params: { slug: item.slug } })}>
            <Card padded={false} style={{ width: 96, height: 64, alignItems: 'center', justifyContent: 'center', padding: space[2] }}>
              <AppImage kind="raw" url={item.logoUrl} width={80} height={40} contentFit="contain" radius={0} backgroundColor="transparent" recyclingKey={item.id} />
            </Card>
          </Pressable>
        )}
      />
    </View>
  );
});

export const Testimonials = memo(function Testimonials({ reviews }: { reviews: FeaturedReview[] }) {
  if (!reviews.length) return null;
  return (
    <View>
      <SectionHeader title="Parents love us" />
      <FlatList
        horizontal
        data={reviews.slice(0, 8)}
        keyExtractor={(r) => r.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space[4], gap: space[3] }}
        renderItem={({ item }) => (
          <Card style={{ width: 260, gap: space[2] }}>
            <StarRow value={item.rating} size={14} />
            <Text variant="bodySm" numberOfLines={4}>
              “{item.comment}”
            </Text>
            <Text variant="tiny" color={colors.textMuted} numberOfLines={1}>
              {item.authorName ?? 'A happy parent'} · {item.productName}
            </Text>
          </Card>
        )}
      />
    </View>
  );
});

/** CMS merchandising sections (content/sections): renders image/link tiles generically. */
export const MerchandisingSections = memo(function MerchandisingSections({ sections }: { sections: ContentSectionDto[] | undefined }) {
  const active = (sections ?? []).filter((s) => s.status === 'active' || s.status === 'published' || !s.status);
  if (!active.length) return null;
  return (
    <View>
      {active.map((section) => {
        const items = section.items ?? [];
        if (!items.length) return null;
        return (
          <View key={section.id}>
            <SectionHeader title={section.title ?? section.name} subtitle={section.subtitle ?? undefined} />
            <FlatList
              horizontal
              data={items}
              keyExtractor={(i) => i.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: space[4], gap: space[3] }}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.title ?? section.title ?? 'Offer'}
                  onPress={() => {
                    const link = item.resolvedUrl ?? item.customUrl;
                    if (!link) return;
                    const abs = /^https?:/i.test(link) ? link : `${env.webUrl}${link.startsWith('/') ? '' : '/'}${link}`;
                    openIncomingUrl(abs);
                  }}
                  style={{ width: 200, gap: space[2] }}
                >
                  <AppImage kind="raw" url={item.mobileImageUrl ?? item.imageUrl} width={200} height={140} radius={radius.xl} recyclingKey={item.id} />
                  {item.title ? (
                    <Text variant="bodySm" weight="semibold" numberOfLines={2}>
                      {item.title}
                    </Text>
                  ) : null}
                </Pressable>
              )}
            />
          </View>
        );
      })}
    </View>
  );
});
