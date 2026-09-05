import { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { colors, radius, space } from './theme';

export type BadgeTone = 'brand' | 'highlight' | 'success' | 'warning' | 'danger' | 'neutral' | 'premium' | 'info';

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  brand: { bg: colors.brandSoft, fg: colors.primary[700] },
  highlight: { bg: colors.highlight, fg: colors.neutral[900] },
  success: { bg: colors.okSoft, fg: colors.success[700] },
  warning: { bg: colors.warnSoft, fg: colors.warning[700] },
  danger: { bg: colors.errorSoft, fg: colors.danger[700] },
  neutral: { bg: colors.surfaceSubtle, fg: colors.textSecondary },
  premium: { bg: colors.wonder[50], fg: colors.wonder[700] },
  info: { bg: colors.info[50], fg: colors.info[700] },
};

export const Badge = memo(function Badge({ label, tone = 'neutral', style }: { label: string; tone?: BadgeTone; style?: StyleProp<ViewStyle> }) {
  const t = TONES[tone];
  return (
    <View style={[{ backgroundColor: t.bg, borderRadius: radius.full, paddingHorizontal: space[2], paddingVertical: 2, alignSelf: 'flex-start' }, style]} accessibilityRole="text">
      <Text variant="tiny" color={t.fg} weight="semibold">
        {label}
      </Text>
    </View>
  );
});
