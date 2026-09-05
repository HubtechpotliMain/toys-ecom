import { ActivityIndicator, FlatList, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Card, EmptyState, ErrorState, LoadingState, StarRow, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useProductReviews } from '@/features/catalog/hooks';
import { formatDate } from '@/core/utils/format';

export default function ProductReviewsRoute() {
  const { id, name } = useLocalSearchParams<{ slug: string; id: string; name?: string }>();
  const reviews = useProductReviews(String(id ?? ''));
  return (
    <Screen>
      <Header title="Reviews" subtitle={name ? String(name) : undefined} />
      {reviews.isLoading ? (
        <LoadingState />
      ) : reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />
      ) : (
        <FlatList
          data={reviews.reviews}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: space[4], gap: space[3] }}
          onEndReached={() => reviews.hasNextPage && !reviews.isFetchingNextPage && void reviews.fetchNextPage()}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={<EmptyState title="No reviews yet" message="Be the first to share how your little one liked it." icon="chatbubble-ellipses-outline" />}
          ListFooterComponent={reviews.isFetchingNextPage ? <ActivityIndicator color={colors.brand} /> : null}
          renderItem={({ item }) => (
            <Card style={{ gap: space[1] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <StarRow value={item.rating} size={14} />
                <Text variant="tiny" color={colors.textMuted}>
                  {formatDate(item.createdAt)}
                </Text>
              </View>
              {item.title ? (
                <Text variant="bodySm" weight="semibold">
                  {item.title}
                </Text>
              ) : null}
              <Text variant="bodySm" color={colors.textSecondary}>
                {item.comment}
              </Text>
              <Text variant="tiny" color={colors.textMuted}>
                {item.authorName ?? 'Verified parent'}
                {item.isVerifiedPurchase ? ' · Verified purchase' : ''}
              </Text>
            </Card>
          )}
        />
      )}
    </Screen>
  );
}
