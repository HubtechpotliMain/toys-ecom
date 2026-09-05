import { useEffect , useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, EmptyState, ErrorState, LoadingState, Pressable, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useMarkAllRead, useMarkNotificationRead, useNotifications } from '@/features/account/hooks';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { openIncomingUrl } from '@/core/linking/handler';
import { env } from '@/core/config/env';
import { relativeTime } from '@/core/utils/format';
import { pushNotifications } from '@/core/notifications/push';
import { analytics } from '@/core/analytics/analytics';


const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  order_confirmed: 'checkmark-circle-outline', payment_success: 'card-outline', payment_failed: 'alert-circle-outline', order_shipped: 'airplane-outline', out_for_delivery: 'bicycle-outline', delivered: 'gift-outline', refund_processed: 'cash-outline', offer: 'pricetag-outline', price_drop: 'trending-down-outline', back_in_stock: 'cube-outline',
};

export default function NotificationsRoute() {
  const status = useAuthStore((s) => s.status);
  const list = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllRead();

  useEffect(() => analytics.screen('notifications'), []);

  if (status !== 'authenticated') return <RequireAuth title="Sign in to see notifications" message="Order and delivery updates appear here." />;

  return (
    <Screen>
      <Header title="Notifications" right={list.unread ? <Button title="Mark all read" size="sm" variant="ghost" onPress={() => markAll.mutate()} /> : null} />
      <PermissionNudge />
      {list.isLoading ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ paddingBottom: space[12] }}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
          onEndReachedThreshold={0.5}
          onRefresh={() => void list.refetch()}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          ListEmptyComponent={<EmptyState title="You're all caught up" message="Order and delivery updates will show up here." icon="notifications-outline" />}
          ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={colors.brand} style={{ padding: space[4] }} /> : null}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.isRead ? '' : 'Unread. '}${item.title}. ${item.message}`}
              onPress={() => {
                if (!item.isRead) markRead.mutate(item.id);
                if (item.linkUrl) openIncomingUrl(/^https?:/i.test(item.linkUrl) ? item.linkUrl : `${env.webUrl}${item.linkUrl}`, 'push');
              }}
              style={{ flexDirection: 'row', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], backgroundColor: item.isRead ? colors.surface : colors.highlightSoft, borderBottomWidth: 1, borderBottomColor: colors.border }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={ICONS[item.type] ?? 'notifications-outline'} size={20} color={colors.brandDark} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodySm" weight={item.isRead ? 'medium' : 'bold'}>
                  {item.title}
                </Text>
                <Text variant="bodySm" color={colors.textSecondary}>
                  {item.message}
                </Text>
                <Text variant="tiny" color={colors.textMuted}>
                  {relativeTime(item.createdAt)}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

function PermissionNudge() {
  const [state, setState] = useStateSafe<'granted' | 'denied' | 'undetermined' | null>(null);
  useEffect(() => {
    void pushNotifications.permissionStatus().then(setState);
  }, [setState]);
  if (state !== 'undetermined') return null;
  return (
    <View style={{ margin: space[4], padding: space[4], borderRadius: 12, backgroundColor: colors.highlightSoft, gap: space[2] }}>
      <Text variant="headingSm">Get delivery updates on your phone</Text>
      <Text variant="bodySm" color={colors.textSecondary}>
        {"We'll only notify you about your orders unless you opt in to offers."}
      </Text>
      <Button title="Turn on notifications" size="sm" onPress={() => void pushNotifications.requestPermission().then(() => pushNotifications.permissionStatus().then(setState))} />
    </View>
  );
}
function useStateSafe<T>(initial: T): [T, (v: T) => void] {
  const [v, setV] = useState(initial);
  const mounted = useRef(true);
  useEffect(() => () => void (mounted.current = false), []);
  const set = useCallback((n: T) => {
    if (mounted.current) setV(n);
  }, []);
  return [v, set];
}
