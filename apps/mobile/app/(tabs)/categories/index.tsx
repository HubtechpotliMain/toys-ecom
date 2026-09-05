import { useCallback, useEffect } from 'react';
import { FlatList, RefreshControl, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppImage, EmptyState, ErrorState, Pressable, Skeleton, Text, colors, radius, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useCategoryTree, useDiscoveryNav } from '@/features/catalog/hooks';
import type { CategoryTreeNode } from '@/core/api/types';
import { analytics } from '@/core/analytics/analytics';

export default function CategoriesTab() {
  const tree = useCategoryTree();
  const nav = useDiscoveryNav();
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - space[4] * 2 - space[3]) / 2);

  useEffect(() => analytics.screen('categories'), []);

  const renderItem = useCallback(
    ({ item }: { item: CategoryTreeNode }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.subcategories.length} subcategories`} onPress={() => router.push({ pathname: '/categories/[slug]', params: { slug: item.slug } })} style={{ width: tile, marginBottom: space[4] }}>
        <AppImage kind="raw" url={item.imageUrl} width={tile} height={Math.round(tile * 0.75)} radius={radius.xl} backgroundColor={colors.highlightSoft} recyclingKey={item.id} />
        <Text variant="headingSm" style={{ marginTop: space[2] }} numberOfLines={1}>
          {item.name}
        </Text>
        {item.subcategories.length ? (
          <Text variant="tiny" color={colors.textMuted} numberOfLines={1}>
            {item.subcategories
              .slice(0, 3)
              .map((s) => s.name)
              .join(' · ')}
          </Text>
        ) : null}
      </Pressable>
    ),
    [tile],
  );

  const ages = nav.data?.age ?? [];

  return (
    <Screen>
      <Header title="Categories" back={false} large />
      {tree.isLoading ? (
        <View style={{ paddingHorizontal: space[4], flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} width={tile} height={tile * 0.75 + 40} radius={radius.xl} />
          ))}
        </View>
      ) : tree.isError ? (
        <ErrorState error={tree.error} onRetry={() => void tree.refetch()} />
      ) : (
        <FlatList
          data={tree.data ?? []}
          keyExtractor={(c) => c.id}
          renderItem={renderItem}
          numColumns={2}
          columnWrapperStyle={{ gap: space[3], paddingHorizontal: space[4] }}
          contentContainerStyle={{ paddingBottom: space[12] }}
          refreshControl={<RefreshControl refreshing={tree.isRefetching} onRefresh={() => void tree.refetch()} tintColor={colors.brand} />}
          ListHeaderComponent={
            ages.length ? (
              <View style={{ paddingBottom: space[4] }}>
                <Text variant="label" color={colors.textSecondary} style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
                  SHOP BY AGE
                </Text>
                <FlatList
                  horizontal
                  data={ages}
                  keyExtractor={(a) => a.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
                  renderItem={({ item }) => (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Toys for ${item.name}`} onPress={() => router.push({ pathname: '/explore/[type]/[slug]', params: { type: 'age', slug: item.slug } })} style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[3], height: 40, borderRadius: radius.full, backgroundColor: colors.wonder[50] }}>
                      {item.emoji ? <Text variant="bodyMd">{item.emoji}</Text> : <Ionicons name="happy-outline" size={16} color={colors.wonder[700]} />}
                      <Text variant="bodySm" weight="semibold" color={colors.wonder[700]}>
                        {item.name}
                      </Text>
                    </Pressable>
                  )}
                />
              </View>
            ) : null
          }
          ListEmptyComponent={<EmptyState title="No categories yet" message="Pull down to refresh." icon="grid-outline" />}
        />
      )}
    </Screen>
  );
}
