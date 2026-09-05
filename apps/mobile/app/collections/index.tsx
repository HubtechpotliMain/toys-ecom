import { FlatList, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { AppImage, ErrorState, LoadingState, Pressable, Text, colors, radius, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useCollections } from '@/features/catalog/hooks';

export default function CollectionsRoute() {
  const collections = useCollections();
  const { width } = useWindowDimensions();
  const w = width - space[4] * 2;
  return (
    <Screen>
      <Header title="Collections" />
      {collections.isLoading ? (
        <LoadingState />
      ) : collections.isError ? (
        <ErrorState error={collections.error} onRetry={() => void collections.refetch()} />
      ) : (
        <FlatList
          data={collections.data ?? []}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: space[4], gap: space[3] }}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} collection`} onPress={() => router.push({ pathname: '/collections/[slug]', params: { slug: item.slug } })}>
              <AppImage kind="raw" url={item.imageUrl} width={w} height={Math.round(w * 0.42)} radius={radius.xl} backgroundColor={colors.trust} recyclingKey={item.id} />
              <Text variant="headingMd" color={colors.textInverse} style={{ position: 'absolute', left: space[4], bottom: space[4], right: space[4], textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 }} numberOfLines={2}>
                {item.name}
              </Text>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
