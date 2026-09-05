import { FlatList, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { AppImage, Card, ErrorState, LoadingState, Pressable, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useBrands } from '@/features/catalog/hooks';

export default function BrandsRoute() {
  const brands = useBrands();
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - space[4] * 2 - space[3] * 2) / 3);
  return (
    <Screen>
      <Header title="Brands" />
      {brands.isLoading ? (
        <LoadingState />
      ) : brands.isError ? (
        <ErrorState error={brands.error} onRetry={() => void brands.refetch()} />
      ) : (
        <FlatList
          data={brands.data ?? []}
          keyExtractor={(b) => b.id}
          numColumns={3}
          columnWrapperStyle={{ gap: space[3], paddingHorizontal: space[4] }}
          contentContainerStyle={{ paddingVertical: space[4], gap: space[3] }}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} brand`} onPress={() => router.push({ pathname: '/brands/[slug]', params: { slug: item.slug } })} style={{ width: tile }}>
              <Card padded={false} style={{ height: tile, alignItems: 'center', justifyContent: 'center', padding: space[2], gap: space[1] }}>
                {item.logoUrl ? (
                  <AppImage kind="raw" url={item.logoUrl} width={tile - space[4]} height={tile * 0.45} contentFit="contain" radius={0} backgroundColor="transparent" />
                ) : (
                  <View style={{ width: tile * 0.45, height: tile * 0.45, borderRadius: 999, backgroundColor: colors.highlightSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Text variant="headingMd">{item.name.slice(0, 1)}</Text>
                  </View>
                )}
                <Text variant="tiny" weight="semibold" numberOfLines={1} align="center">
                  {item.name}
                </Text>
              </Card>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
