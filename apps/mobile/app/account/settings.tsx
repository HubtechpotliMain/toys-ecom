import { useEffect, useState } from 'react';
import { Linking, ScrollView, Switch, View } from 'react-native';
import { Card, Divider, LoadingState, Text, Button, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { usePreferences, useUpdatePreferences } from '@/features/account/hooks';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { pushNotifications } from '@/core/notifications/push';

function Row({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyMd">{label}</Text>
        {hint ? (
          <Text variant="bodySm" color={colors.textSecondary}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: colors.brand }} accessibilityLabel={label} accessibilityHint={hint} />
    </View>
  );
}

export default function SettingsRoute() {
  const status = useAuthStore((s) => s.status);
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  const [permission, setPermission] = useState<'granted' | 'denied' | 'undetermined' | null>(null);

  useEffect(() => {
    void pushNotifications.permissionStatus().then(setPermission);
  }, []);

  if (status !== 'authenticated') return <RequireAuth />;
  const p = prefs.data;

  return (
    <Screen>
      <Header title="Preferences" />
      {prefs.isLoading || !p ? (
        <LoadingState />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
          <Text variant="label" color={colors.textSecondary}>
            PUSH NOTIFICATIONS
          </Text>
          <Card padded style={{ paddingVertical: 0 }}>
            {permission === 'denied' ? (
              <View style={{ paddingVertical: space[3], gap: space[2] }}>
                <Text variant="bodySm" color={colors.textSecondary}>
                  Notifications are turned off for this app in your phone settings.
                </Text>
                <Button title="Open settings" size="sm" variant="outline" onPress={() => void Linking.openSettings()} />
              </View>
            ) : permission === 'undetermined' ? (
              <View style={{ paddingVertical: space[3] }}>
                <Button title="Turn on order updates" size="sm" onPress={() => void pushNotifications.requestPermission().then(() => pushNotifications.permissionStatus().then(setPermission))} />
              </View>
            ) : null}
            <Row label="Order updates" hint="Confirmation, shipping and delivery. Always on while notifications are allowed." value={permission === 'granted'} onChange={() => undefined} disabled />
            <Divider />
            <Row label="Offers and recommendations" hint="Occasional deals and picks — never more than two a day, never at night." value={Boolean(p.notificationPush && p.marketingPush)} onChange={(v) => update.mutate({ notificationPush: v, marketingPush: v })} disabled={permission !== 'granted'} />
          </Card>

          <Text variant="label" color={colors.textSecondary}>
            EMAIL
          </Text>
          <Card padded style={{ paddingVertical: 0 }}>
            <Row label="Order emails" value={p.notificationEmail} onChange={(v) => update.mutate({ notificationEmail: v })} />
            <Divider />
            <Row label="Offers by email" value={Boolean(p.marketingEmail)} onChange={(v) => update.mutate({ marketingEmail: v })} />
          </Card>
        </ScrollView>
      )}
    </Screen>
  );
}
