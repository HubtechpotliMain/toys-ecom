import { memo } from 'react';
import { View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useAuthStore } from '@/features/auth/store';

/** Protected-route placeholder: explains why, then opens the login modal and returns here. */
export const RequireAuth = memo(function RequireAuth({ title = 'Sign in to continue', message = 'Your orders, wishlist and addresses are saved to your account.' }: { title?: string; message?: string }) {
  const pathname = usePathname();
  const setPendingRedirect = useAuthStore((s) => s.setPendingRedirect);
  return (
    <Screen>
      <Header title="" />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[3] }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.highlightSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="lock-closed-outline" size={32} color={colors.brand} />
        </View>
        <Text variant="headingLg" align="center" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="bodySm" color={colors.textSecondary} align="center">
          {message}
        </Text>
        <Button
          title="Sign in or create account"
          size="lg"
          onPress={() => {
            setPendingRedirect(JSON.stringify({ pathname }));
            router.push('/auth/login');
          }}
        />
      </View>
    </Screen>
  );
});
