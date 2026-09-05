import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { AppImage, ErrorState, IconButton, Pressable, Skeleton, Text, colors, radius, space } from '@/core/ui';
import { useHomeData, useHomeDeferred, useRecommendations } from './hooks';
import { BannerCarousel } from './components/BannerCarousel';
import { BrandStrip, CollectionsRow, MerchandisingSections, ShopByAge, ShopByCategory, Testimonials } from './components/HomeSections';
import { ProductRail } from '@/features/catalog/components/ProductRail';
import { useAuthStore } from '@/features/auth/store';
import { useUnreadCount } from '@/features/account/hooks';
import { analytics } from '@/core/analytics/analytics';

const LOGO = require('../../../assets/images/icon.png');

/**
 * Home: 2 requests above the fold, everything else deferred a frame later.
 * Sections render from CMS/API data only — nothing is hard-coded.
 */
export const HomeScreen = memo(function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { data, banners } = useHomeData();
  const [deferred, setDeferred] = useState(false);
  const { cms, sections, ageGroups } = useHomeDeferred(deferred);
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  const unread = useUnreadCount();
  const recs = useRecommendations('home_personalized', deferred && status === 'authenticated');

  useEffect(() => {
    analytics.screen('home');
    const t = setTimeout(() => setDeferred(true), 350);
    return () => clearTimeout(t);
  }, []);

  const refreshing = data.isFetching && !data.isLoading;
  const onRefresh = useCallback(() => {
    void data.refetch();
    void banners.refetch();
    void sections.refetch();
  }, [banners, data, sections]);

  const home = data.data;
  const heroSlots = useMemo(() => banners.data?.byPosition?.['hero'] ?? [], [banners.data]);
  const announcements = home?.announcements?.filter((a) => a.isActive) ?? [];
  const trustedBrands = useMemo(() => {
    const tb = home?.trustedBrands;
    const curated = [...(tb?.row1 ?? []), ...(tb?.row2 ?? [])].map((b) => ({ id: b.id, name: b.name, slug: b.slug, logoUrl: b.logoUrl ?? null }));
    return curated.length ? curated : (home?.brands ?? []);
  }, [home?.trustedBrands, home?.brands]);
  const cmsBlocks = cms.data?.blocks ?? [];
  const hasBlock = (key: string) => (cmsBlocks.length ? cmsBlocks.some((b) => b.componentKey === key) : true);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top, backgroundColor: colors.highlight }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4], paddingVertical: space[2], gap: space[3] }}>
          <Image source={LOGO} style={{ width: 36, height: 36, borderRadius: 18 }} accessibilityLabel="Khilona Junction" contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text variant="tiny" color={colors.neutral[800]}>
              {status === 'authenticated' && user?.firstName ? `Hi ${user.firstName}` : 'Welcome to'}
            </Text>
            <Text variant="headingSm" color={colors.neutral[900]}>
              Khilona Junction
            </Text>
          </View>
          <IconButton name="notifications-outline" accessibilityLabel="Notifications" badge={unread.data?.unreadCount} onPress={() => router.push(status === 'authenticated' ? '/account/notifications' : '/auth/login')} />
        </View>
        <Pressable accessibilityRole="search" accessibilityLabel="Search toys, brands and categories" onPress={() => router.push('/(tabs)/search')} style={{ marginHorizontal: space[4], marginBottom: space[3], height: 44, borderRadius: radius.full, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4], gap: space[2] }}>
          <Ionicons name="search-outline" size={20} color={colors.textMuted} />
          <Text variant="bodyMd" color={colors.textMuted}>
            Search toys, brands, ages…
          </Text>
        </Pressable>
      </View>

      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />} contentContainerStyle={{ paddingBottom: space[12] }} showsVerticalScrollIndicator={false}>
        {announcements.length ? (
          <View style={{ backgroundColor: colors.trust, paddingVertical: space[1], paddingHorizontal: space[4] }} accessibilityRole="text">
            <Text variant="tiny" color={colors.textInverse} weight="semibold" numberOfLines={1}>
              {announcements.map((a) => a.message).join('   •   ')}
            </Text>
          </View>
        ) : null}

        {banners.isLoading ? (
          <View style={{ padding: space[4] }}>
            <Skeleton height={190} radius={radius.xl} />
          </View>
        ) : heroSlots.length ? (
          <View style={{ paddingTop: space[4], gap: space[4] }}>
            {heroSlots.map((slot) => (
              <BannerCarousel key={slot.id} slot={slot} />
            ))}
          </View>
        ) : home?.hero?.[0] ? (
          <HeroFallback hero={home.hero[0]} />
        ) : null}

        {data.isError && !home ? (
          <ErrorState error={data.error} onRetry={() => void data.refetch()} compact />
        ) : null}

        {hasBlock('shop_by_category') ? <ShopByCategory payload={home?.shopByCategory ?? null} fallback={home?.categories ?? []} /> : null}

        <ProductRail title="Featured picks" products={home?.featuredProducts} loading={data.isLoading} onSeeAll={() => router.push({ pathname: '/products', params: { featured: 'true' } })} />
        <ProductRail title="Bestsellers" subtitle="What families are loving" products={home?.bestSellers} loading={data.isLoading} onSeeAll={() => router.push({ pathname: '/collections/[slug]', params: { slug: 'best-sellers' } })} />
        <ShopByAge groups={ageGroups.data} />
        <ProductRail title="New arrivals" products={home?.newArrivals} loading={data.isLoading} onSeeAll={() => router.push({ pathname: '/products', params: { sort: 'newest' } })} />
        {status === 'authenticated' ? <ProductRail title="Picked for you" products={recs.data} loading={recs.isLoading} /> : null}
        {hasBlock('featured_collections') ? <CollectionsRow collections={home?.collections ?? []} /> : null}
        <ProductRail title="Trending now" products={home?.trendingProducts} loading={data.isLoading} onSeeAll={() => router.push({ pathname: '/products', params: { sort: 'popular' } })} />
        <MerchandisingSections sections={sections.data} />
        {hasBlock('brand_strip') ? <BrandStrip brands={trustedBrands} heading={home?.trustedBrands?.heading} /> : null}
        {hasBlock('testimonials') ? <Testimonials reviews={home?.featuredReviews ?? []} /> : null}
      </ScrollView>
    </View>
  );
});

function HeroFallback({ hero }: { hero: { title: string; subtitle: string | null; imageUrl: string | null; ctaText: string | null; ctaLink: string | null } }) {
  return (
    <View style={{ padding: space[4] }}>
      <AppImage kind="raw" url={hero.imageUrl} width={360} height={200} radius={radius.xl} style={{ width: '100%' }} />
      <View style={{ position: 'absolute', left: space[8], bottom: space[8], right: space[8] }}>
        <Text variant="headingLg" color={colors.textInverse} style={{ textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 }}>
          {hero.title}
        </Text>
        {hero.subtitle ? (
          <Text variant="bodySm" color={colors.textInverse}>
            {hero.subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
