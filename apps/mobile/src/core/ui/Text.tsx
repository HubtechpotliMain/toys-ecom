import { memo } from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { colors, typography, type TypographyVariant } from './theme';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: string;
  align?: TextStyle['textAlign'];
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
}

const WEIGHT_FAMILY = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/**
 * The only text primitive. Variants map 1:1 to the web type scale; system
 * font scaling is honoured but capped so layouts stay usable at large sizes.
 */
export const Text = memo(function Text({ variant = 'bodyMd', color = colors.text, align, weight, style, ...rest }: TextProps) {
  const base = typography[variant];
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={1.4}
      {...rest}
      style={[
        { fontSize: base.fontSize, lineHeight: base.lineHeight, fontFamily: weight ? WEIGHT_FAMILY[weight] : base.fontFamily, letterSpacing: base.letterSpacing, color, textAlign: align },
        style,
      ]}
    />
  );
});
