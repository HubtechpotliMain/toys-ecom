import { memo } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, colors, space } from '@/core/ui';
import { useIsOnline } from './netinfo';

/** Thin persistent strip under the header while the device is offline. */
export const OfflineBanner = memo(function OfflineBanner() {
  const online = useIsOnline();
  if (online) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], backgroundColor: colors.neutral[800], paddingVertical: space[1] }}>
      <Ionicons name="cloud-offline-outline" size={14} color={colors.textInverse} />
      <Text variant="tiny" color={colors.textInverse} weight="semibold">
        {"You're offline — showing saved content"}
      </Text>
    </View>
  );
});
