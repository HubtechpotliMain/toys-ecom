import { Alert, ScrollView, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, ErrorState, LoadingState, Pressable, Text, colors, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useSessions } from '@/features/account/hooks';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { authApi } from '@/features/auth/api';
import { qk } from '@/core/api/query-keys';
import { formatDateTime } from '@/core/utils/format';
import { errorMessage } from '@/core/api/errors';

export default function SecurityRoute() {
  const status = useAuthStore((s) => s.status);
  const signOut = useAuthStore((s) => s.signOut);
  const sessions = useSessions();
  const qc = useQueryClient();
  const revoke = useMutation({
    mutationFn: (id: string) => authApi.revokeSession(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.account.sessions });
      toast.success('Device signed out');
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (status !== 'authenticated') return <RequireAuth />;

  const label = (s: { clientPlatform: string | null; userAgent: string | null; transport: string }) => {
    if (s.clientPlatform === 'ios') return 'iPhone app';
    if (s.clientPlatform === 'android') return 'Android app';
    if (s.transport === 'bearer') return 'Mobile app';
    const ua = s.userAgent ?? '';
    if (/mobile/i.test(ua)) return 'Mobile browser';
    return 'Web browser';
  };

  return (
    <Screen>
      <Header title="Security & devices" />
      {sessions.isLoading ? (
        <LoadingState />
      ) : sessions.isError ? (
        <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }}>
          <Text variant="bodySm" color={colors.textSecondary}>
            {"Devices currently signed in to your account. Sign out any you don't recognise."}
          </Text>
          {(sessions.data ?? []).map((s) => (
            <Card key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <Ionicons name={s.clientPlatform === 'ios' || s.clientPlatform === 'android' ? 'phone-portrait-outline' : 'laptop-outline'} size={24} color={colors.textSecondary} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                  <Text variant="bodySm" weight="semibold">
                    {label(s)}
                  </Text>
                  {s.appVersion ? <Badge label={`v${s.appVersion}`} tone="neutral" /> : null}
                </View>
                <Text variant="tiny" color={colors.textMuted}>
                  Last active {formatDateTime(s.lastActiveAt)}
                  {s.ipAddress ? ` · ${s.ipAddress}` : ''}
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Sign out ${label(s)}`} onPress={() => revoke.mutate(s.id)}>
                <Ionicons name="log-out-outline" size={22} color={colors.error} />
              </Pressable>
            </Card>
          ))}
          <Button
            title="Sign out of all devices"
            variant="danger"
            onPress={() =>
              Alert.alert('Sign out everywhere?', 'Every device, including this one, will need to sign in again.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign out all', style: 'destructive', onPress: () => void signOut({ everywhere: true }) },
              ])
            }
          />
        </ScrollView>
      )}
    </Screen>
  );
}
