import { memo, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { colors, space, TOUCH_TARGET } from './theme';

interface HeaderProps {
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  left?: ReactNode;
  transparent?: boolean;
  large?: boolean;
}

/** Native-feeling header with safe-area padding; used instead of the stack header for full control. */
export const Header = memo(function Header({ title, subtitle, back = true, right, left, transparent = false, large = false }: HeaderProps) {
  const insets = useSafeAreaInsets();
  const canBack = back && router.canGoBack();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: transparent ? 'transparent' : colors.surface, borderBottomWidth: transparent || large ? 0 : 1, borderBottomColor: colors.border }}>
      <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[2], gap: space[1] }}>
        {left ?? (canBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
        ) : back ? (
          // Opened from a deep link or notification with no history: offer Home instead of a dead end.
          <Pressable accessibilityRole="button" accessibilityLabel="Go to Home" onPress={() => router.replace('/(tabs)')} style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="home-outline" size={22} color={colors.text} />
          </Pressable>
        ) : (
          <View style={{ width: space[2] }} />
        ))}
        {!large ? (
          <View style={{ flex: 1, gap: 0 }}>
            {title ? (
              <Text variant="headingSm" numberOfLines={1} accessibilityRole="header">
                {title}
              </Text>
            ) : null}
            {subtitle ? (
              <Text variant="tiny" color={colors.textMuted} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>{right}</View>
      </View>
      {large && title ? (
        <View style={{ paddingHorizontal: space[4], paddingBottom: space[3] }}>
          <Text variant="displayLg" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="bodySm" color={colors.textSecondary}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

export const Screen = memo(function Screen({ children, style, padded = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return <View style={[{ flex: 1, backgroundColor: colors.background, paddingHorizontal: padded ? space[4] : 0 }, style]}>{children}</View>;
});
