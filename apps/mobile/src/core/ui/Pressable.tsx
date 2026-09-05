import { forwardRef } from 'react';
import { Pressable as RNPressable, type PressableProps as RNPressableProps, type View, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { HIT_SLOP } from './theme';

export interface PressableProps extends Omit<RNPressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'medium' | 'selection' | false;
  /** Scale on press (native feel without Reanimated for simple taps). */
  scaleTo?: number;
}

/**
 * Base tappable. Adds a generous hit slop, opacity/scale feedback and an
 * optional haptic tick. Always pass `accessibilityRole` + label from callers.
 */
export const Pressable = forwardRef<View, PressableProps>(function Pressable(
  { style, pressedStyle, haptic = false, scaleTo = 0.97, onPress, disabled, ...rest },
  ref,
) {
  return (
    <RNPressable
      ref={ref}
      hitSlop={HIT_SLOP}
      disabled={disabled}
      accessibilityState={{ disabled: Boolean(disabled) }}
      onPress={(e) => {
        if (haptic === 'selection') void Haptics.selectionAsync();
        else if (haptic) void Haptics.impactAsync(haptic === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
        onPress?.(e);
      }}
      style={({ pressed }) => [
        style,
        pressed && { opacity: 0.85, transform: [{ scale: scaleTo }] },
        pressed && pressedStyle,
        disabled && { opacity: 0.5 },
      ]}
      {...rest}
    />
  );
});
