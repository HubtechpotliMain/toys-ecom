import { memo } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { colors, radius, space } from './theme';

interface QuantitySelectorProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  busy?: boolean;
  size?: 'sm' | 'md';
  /** Label for screen readers, e.g. the product name. */
  label?: string;
}

export const QuantitySelector = memo(function QuantitySelector({ value, min = 1, max = 10, onChange, busy = false, size = 'md', label }: QuantitySelectorProps) {
  const dim = size === 'sm' ? 32 : 40;
  const canDec = value > min && !busy;
  const canInc = value < max && !busy;
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.button, overflow: 'hidden', alignSelf: 'flex-start' }}
      accessible={false}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Decrease quantity${label ? ` of ${label}` : ''}`}
        disabled={!canDec}
        onPress={() => onChange(value - 1)}
        haptic="selection"
        style={{ width: dim, height: dim, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name={value <= min ? 'trash-outline' : 'remove'} size={18} color={canDec ? colors.text : colors.textMuted} />
      </Pressable>
      <View style={{ minWidth: dim, height: dim, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[2] }} accessible accessibilityRole="text" accessibilityLabel={`Quantity ${value}`} accessibilityLiveRegion="polite">
        {busy ? <ActivityIndicator size="small" color={colors.brand} /> : <Text variant="headingSm">{value}</Text>}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Increase quantity${label ? ` of ${label}` : ''}`}
        disabled={!canInc}
        onPress={() => onChange(value + 1)}
        haptic="selection"
        style={{ width: dim, height: dim, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="add" size={18} color={canInc ? colors.text : colors.textMuted} />
      </Pressable>
    </View>
  );
});
