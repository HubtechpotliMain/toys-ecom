import { forwardRef, useState, type ReactNode } from 'react';
import { TextInput, View, type TextInputProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { colors, fonts, radius, space, TOUCH_TARGET } from './theme';

export interface FieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  hint?: string;
  left?: ReactNode;
  right?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  required?: boolean;
}

/**
 * Labelled text input with inline error announced to screen readers. Inputs
 * are 48dp tall so they are a comfortable touch target; the keyboard type
 * and autofill hints are the caller's responsibility (see feature forms).
 */
export const Field = forwardRef<TextInput, FieldProps>(function Field({ label, error, hint, left, right, containerStyle, inputStyle, required, editable = true, ...input }, ref) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.error : focused ? colors.brand : colors.border;
  return (
    <View style={[{ gap: space[1] }, containerStyle]}>
      {label ? (
        <Text variant="label" color={colors.textSecondary} accessibilityRole="text">
          {label.toUpperCase()}
          {required ? ' *' : ''}
        </Text>
      ) : null}
      <View
        style={{
          minHeight: TOUCH_TARGET + 4,
          borderWidth: 1.5,
          borderColor,
          borderRadius: radius.button,
          backgroundColor: editable ? colors.surface : colors.surfaceSubtle,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[3],
          gap: space[2],
        }}
      >
        {left}
        <TextInput
          ref={ref}
          {...input}
          editable={editable}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={input.accessibilityLabel ?? label}
          accessibilityHint={input.accessibilityHint ?? hint}
          accessibilityState={{ disabled: !editable }}
          style={[{ flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.text, paddingVertical: space[3] }, input.multiline && { minHeight: 110, textAlignVertical: 'top' }, inputStyle]}
          allowFontScaling
          maxFontSizeMultiplier={1.3}
        />
        {right}
      </View>
      {error ? (
        <Text variant="bodySm" color={colors.error} accessibilityLiveRegion="polite" accessibilityRole="alert">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="bodySm" color={colors.textMuted}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});
