import { memo } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { colors, space } from './theme';

interface RatingProps {
  value: number | null | undefined;
  count?: number;
  size?: number;
  showCount?: boolean;
}

export const Rating = memo(function Rating({ value, count, size = 12, showCount = true }: RatingProps) {
  if (value == null || value <= 0) return null;
  const rounded = Math.round(value * 10) / 10;
  const label = `Rated ${rounded} out of 5${count ? ` by ${count} reviews` : ''}`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }} accessible accessibilityRole="text" accessibilityLabel={label}>
      <Ionicons name="star" size={size} color={colors.spark[600]} />
      <Text variant="tiny" color={colors.textSecondary} weight="semibold">
        {rounded.toFixed(1)}
      </Text>
      {showCount && count ? (
        <Text variant="tiny" color={colors.textMuted}>
          ({count})
        </Text>
      ) : null}
    </View>
  );
});

export const StarRow = memo(function StarRow({ value, size = 20 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessible accessibilityRole="text" accessibilityLabel={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={value >= i ? 'star' : value >= i - 0.5 ? 'star-half' : 'star-outline'} size={size} color={colors.spark[600]} />
      ))}
    </View>
  );
});
