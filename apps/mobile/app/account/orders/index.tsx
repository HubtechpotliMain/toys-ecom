import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { router } from 'expo-router';
import type { OrderSummary } from '@repo/types';
import { AppImage, Badge, Card, Chip, EmptyState, ErrorState, LineSkeleton, Pressable, Text, colors, radius, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useOrders } from '@/features/orders/hooks';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { formatDate, statusLabel } from '@/core/utils/format';
import { formatMoney } from '@/core/utils/money';
import { analytics } from '@/core/analytics/analytics';

const FILTERS: { label: string; value?: string }[] = [
  { label: 'All' },
  { label: 'Active', value: 'active' },
  { label: 'Delivered', value: 'delivered' },
  { label: 'Cancelled', value: 'cancelled' },
];

function tone(status: string) {
  if (['delivered', 'completed'].includes(status)) return 'success' as const;
  if (['cancelled', 'failed', 'refunded'].includes(status)) return 'danger' as const;
  if (status === 'pending') return 'warning' as const;
  return 'info' as const;
}

export default function OrdersRoute() {
  const auth = useAuthStore((s) => s.status);
  const [filter, setFilter] = useState<string | undefined>(undefined);
  const orders = useOrders(filter);
  useEffect(() => analytics.screen('orders'), []);

  if (auth !== 'authenticated') return <RequireAuth title="Sign in to see your orders" />;

  return (
    <Screen>
      <Header title="My orders" />
      <View style={{ flexDirection: 'row', gap: space[2], paddingHorizontal: space[4], paddingVertical: space[3] }}>
        {FILTERS.map((f) => (
          <Chip key={f.label} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
        ))}
      </View>
      {orders.isLoading ? (
        <View style={{ padding: space[4] }}>
          <LineSkeleton lines={8} />
        </View>
      ) : orders.isError ? (
        <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
      ) : (
        <FlatList
          data={orders.orders}
          keyExtractor={(o: OrderSummary) => o.id}
          contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[12], gap: space[3] }}
          onEndReached={() => orders.hasNextPage && !orders.isFetchingNextPage && void orders.fetchNextPage()}
          onEndReachedThreshold={0.5}
          onRefresh={() => void orders.refetch()}
          refreshing={orders.isRefetching && !orders.isFetchingNextPage}
          ListEmptyComponent={<EmptyState title="No orders yet" message="Your purchases will appear here." icon="receipt-outline" action={{ label: 'Start shopping', onPress: () => router.replace('/(tabs)') }} />}
          ListFooterComponent={orders.isFetchingNextPage ? <ActivityIndicator color={colors.brand} /> : null}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Order ${item.orderNumber}, ${statusLabel(item.status)}, ${formatMoney(item.totalAmount)}`} onPress={() => router.push({ pathname: '/account/orders/[id]', params: { id: item.id } })}>
              <Card style={{ gap: space[3] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View>
                    <Text variant="bodySm" weight="semibold">
                      #{item.orderNumber}
                    </Text>
                    <Text variant="tiny" color={colors.textMuted}>
                      {formatDate(item.createdAt)} · {item.itemCount} {item.itemCount === 1 ? 'item' : 'items'}
                    </Text>
                  </View>
                  <Badge label={statusLabel(item.status)} tone={tone(item.status)} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                  {(item.itemsPreview ?? []).map((p, i) => (
                    <AppImage key={`${item.id}-${i}`} kind="raw" url={p.imageUrl} width={48} radius={radius.md} recyclingKey={`${item.id}-${i}`} accessibilityLabel={p.productName} />
                  ))}
                  <View style={{ flex: 1 }} />
                  <Text variant="headingSm">{formatMoney(item.totalAmount)}</Text>
                </View>
                {item.paymentStatus === 'pending' && item.status === 'pending' ? (
                  <Text variant="bodySm" color={colors.warn}>
                    Payment pending — tap to complete
                  </Text>
                ) : null}
              </Card>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
