import { useEffect } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Divider, Pressable, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useAuthStore } from '@/features/auth/store';
import { useLoyaltyBalance, useUnreadCount } from '@/features/account/hooks';
import { env } from '@/core/config/env';
import { analytics } from '@/core/analytics/analytics';

type Row = { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; badge?: number; hint?: string };

function MenuGroup({ rows }: { rows: Row[] }) {
  return (
    <Card padded={false}>
      {rows.map((r, i) => (
        <View key={r.label}>
          {i > 0 ? <Divider inset={52} /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={r.badge ? `${r.label}, ${r.badge} new` : r.label} accessibilityHint={r.hint} onPress={r.onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], minHeight: 52 }}>
            <Ionicons name={r.icon} size={22} color={colors.textSecondary} />
            <Text variant="bodyMd" style={{ flex: 1 }}>
              {r.label}
            </Text>
            {r.badge ? (
              <View style={{ backgroundColor: colors.brand, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text variant="tiny" color={colors.textInverse} weight="bold">
                  {r.badge}
                </Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      ))}
    </Card>
  );
}

export default function AccountTab() {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const unread = useUnreadCount();
  const loyalty = useLoyaltyBalance();

  useEffect(() => analytics.screen('account'), []);

  const signedIn = status === 'authenticated';

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'You can sign back in any time with a one-time code.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <Screen>
      <Header title="Account" back={false} large />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        {signedIn ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="headingMd">{(user?.firstName?.[0] ?? user?.email?.[0] ?? '?').toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="headingSm" numberOfLines={1}>
                {[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Khilona member'}
              </Text>
              <Text variant="bodySm" color={colors.textSecondary} numberOfLines={1}>
                {user?.email}
              </Text>
              {loyalty.data ? (
                <Text variant="tiny" color={colors.brandDark} weight="semibold">
                  {loyalty.data.points} reward points
                </Text>
              ) : null}
            </View>
          </Card>
        ) : (
          <Card style={{ gap: space[3] }}>
            <Text variant="headingMd">Sign in for a faster checkout</Text>
            <Text variant="bodySm" color={colors.textSecondary}>
              Track orders, save your wishlist and addresses, and get delivery updates.
            </Text>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <Button title="Sign in" onPress={() => router.push('/auth/login')} style={{ flex: 1 }} />
              <Button title="Create account" variant="outline" onPress={() => router.push('/auth/register')} style={{ flex: 1 }} />
            </View>
          </Card>
        )}

        <MenuGroup
          rows={[
            { icon: 'receipt-outline', label: 'My orders', onPress: () => router.push('/account/orders') },
            { icon: 'heart-outline', label: 'Wishlist', onPress: () => router.push('/account/wishlist') },
            { icon: 'location-outline', label: 'Addresses', onPress: () => router.push('/account/addresses') },
            { icon: 'notifications-outline', label: 'Notifications', onPress: () => router.push('/account/notifications'), badge: unread.data?.unreadCount },
          ]}
        />
        {signedIn ? (
          <MenuGroup
            rows={[
              { icon: 'person-outline', label: 'Profile', onPress: () => router.push('/account/profile') },
              { icon: 'settings-outline', label: 'Preferences & notifications', onPress: () => router.push('/account/settings') },
              { icon: 'shield-checkmark-outline', label: 'Security & devices', onPress: () => router.push('/account/security') },
            ]}
          />
        ) : null}
        <MenuGroup
          rows={[
            { icon: 'help-circle-outline', label: 'Help & FAQ', onPress: () => router.push({ pathname: '/pages/[slug]', params: { slug: 'faq' } }) },
            { icon: 'cube-outline', label: 'Track an order', onPress: () => router.push('/orders/track') },
            { icon: 'document-text-outline', label: 'Policies', onPress: () => router.push('/policies') },
            { icon: 'mail-outline', label: 'Contact us', onPress: () => router.push('/pages/contact') },
          ]}
        />
        {signedIn ? <Button title="Sign out" variant="outline" fullWidth onPress={confirmSignOut} /> : null}
        <Text variant="tiny" color={colors.textMuted} align="center">
          Khilona Junction v{env.appVersion} ({env.buildNumber}) · {env.appEnv !== 'production' ? env.appEnv : ''}
        </Text>
      </ScrollView>
    </Screen>
  );
}
