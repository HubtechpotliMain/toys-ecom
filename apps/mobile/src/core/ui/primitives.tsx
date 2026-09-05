import { memo, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { colors, radius, shadow, space, TOUCH_TARGET } from './theme';

export const Divider = memo(function Divider({ inset = 0, style }: { inset?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.border, marginLeft: inset }, style]} accessibilityElementsHidden />;
});

export const Card = memo(function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return <View style={[{ backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: padded ? space[4] : 0 }, shadow.card, style]}>{children}</View>;
});

export const Row = memo(function Row({ children, style, gap = space[2], align = 'center', justify = 'flex-start' }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number; align?: ViewStyle['alignItems']; justify?: ViewStyle['justifyContent'] }) {
  return <View style={[{ flexDirection: 'row', alignItems: align, justifyContent: justify, gap }, style]}>{children}</View>;
});

export const Chip = memo(function Chip({ label, selected, onPress, icon, accessibilityLabel }: { label: string; selected?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap; accessibilityLabel?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      haptic="selection"
      style={{
        minHeight: 36,
        paddingHorizontal: space[3],
        borderRadius: radius.full,
        backgroundColor: selected ? colors.neutral[900] : colors.surface,
        borderWidth: 1.5,
        borderColor: selected ? colors.neutral[900] : colors.border,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
      }}
    >
      {icon ? <Ionicons name={icon} size={14} color={selected ? colors.textInverse : colors.textSecondary} /> : null}
      <Text variant="bodySm" weight="medium" color={selected ? colors.textInverse : colors.text}>
        {label}
      </Text>
    </Pressable>
  );
});

export const IconButton = memo(function IconButton({
  name,
  onPress,
  accessibilityLabel,
  color = colors.text,
  size = 22,
  badge,
  style,
  tone = 'plain',
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  accessibilityLabel: string;
  color?: string;
  size?: number;
  badge?: number;
  style?: StyleProp<ViewStyle>;
  tone?: 'plain' | 'filled';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${accessibilityLabel}, ${badge} items` : accessibilityLabel}
      onPress={onPress}
      haptic="selection"
      style={[{ width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: tone === 'filled' ? colors.surfaceSubtle : 'transparent' }, style]}
    >
      <Ionicons name={name} size={size} color={color} />
      {badge ? (
        <View style={{ position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }} accessibilityElementsHidden>
          <Text variant="tiny" color={colors.textInverse} weight="bold">
            {badge > 99 ? '99+' : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
});

export const SectionHeader = memo(function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: space[4], paddingBottom: space[3], paddingTop: space[6] }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headingLg" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodySm" color={colors.textSecondary}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`${action.label}: ${title}`} onPress={action.onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: space[1] }}>
          <Text variant="bodySm" weight="semibold" color={colors.brandDark}>
            {action.label}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.brandDark} />
        </Pressable>
      ) : null}
    </View>
  );
});
