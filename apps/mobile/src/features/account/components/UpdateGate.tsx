import { memo, type ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { Button, Text, colors, space } from '@/core/ui';
import { env } from '@/core/config/env';
import { usePublicSettings } from '@/features/account/hooks';

/**
 * Forced-update screen. Reads `mobile.minSupportedBuild` from /settings/public
 * (env-driven on the API) and blocks builds below it. Fails open when the
 * settings call fails so a network blip never locks anyone out.
 */
export const UpdateGate = memo(function UpdateGate({ children }: { children: ReactNode }) {
  const { data } = usePublicSettings();
  const mobile = data?.mobile;
  const blocked = Boolean(mobile && mobile.minSupportedBuild > env.buildNumber);
  if (!blocked) return <>{children}</>;
  const storeUrl = env.platform === 'ios' ? mobile?.iosStoreUrl : mobile?.androidStoreUrl;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[4], backgroundColor: colors.background }}>
      <Text variant="displayLg" align="center" accessibilityRole="header">
        Update required
      </Text>
      <Text variant="bodyMd" color={colors.textSecondary} align="center">
        This version of Khilona Junction is no longer supported. Please update to keep shopping safely.
      </Text>
      {storeUrl ? <Button title="Update now" onPress={() => void Linking.openURL(storeUrl)} size="lg" /> : null}
    </View>
  );
});
