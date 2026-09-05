import { Platform } from 'react-native';
import {
  accent,
  danger,
  info,
  neutral,
  primary,
  spark,
  success,
  warning,
  wonder,
} from '@repo/config/tokens';

/**
 * Mobile theme derived from the shared brand tokens (packages/config/tokens).
 * Scales stay identical to the web (joy orange, trust navy, Khilona yellow,
 * wonder violet); only units change — the web's rem/px strings become dp.
 */
export const colors = {
  primary,
  accent,
  neutral,
  success,
  warning,
  danger,
  info,
  spark,
  wonder,

  // Semantic aliases used throughout the UI kit.
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: neutral[50],
  surfaceSubtle: neutral[100],
  border: neutral[200],
  borderStrong: neutral[300],
  text: neutral[900],
  textSecondary: neutral[600],
  textMuted: neutral[500],
  textInverse: '#FFFFFF',
  brand: primary[500],
  brandDark: primary[600],
  brandSoft: primary[50],
  trust: accent[700],
  highlight: spark[500],
  highlightSoft: spark[50],
  premium: wonder[500],
  error: danger[600],
  errorSoft: danger[50],
  ok: success[600],
  okSoft: success[50],
  warn: warning[600],
  warnSoft: warning[50],
  overlay: 'rgba(26, 26, 26, 0.5)',
  skeleton: neutral[200],
  skeletonShine: neutral[100],
} as const;

/** 4dp base scale — same steps as tokens/spacing.ts. */
export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  14: 56,
  16: 64,
  20: 80,
} as const;

export const radius = {
  none: 0,
  sm: 4,
  md: 8,
  button: 8,
  card: 12,
  lg: 12,
  xl: 16,
  '2xl': 20,
  sheet: 24,
  full: 9999,
} as const;

export const fonts = {
  display: Platform.select({ ios: 'Manrope_700Bold', android: 'Manrope_700Bold', default: 'System' }) as string,
  displayMedium: 'Manrope_600SemiBold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export type TypographyVariant =
  | 'displayXl'
  | 'displayLg'
  | 'headingLg'
  | 'headingMd'
  | 'headingSm'
  | 'bodyLg'
  | 'bodyMd'
  | 'bodySm'
  | 'label'
  | 'tiny'
  | 'productName'
  | 'price'
  | 'priceCompare'
  | 'discount'
  | 'button';

/** Mirrors tokens/typography.ts (rem → dp at 16dp base). */
export const typography: Record<TypographyVariant, { fontSize: number; lineHeight: number; fontFamily: string; letterSpacing?: number }> = {
  displayXl: { fontSize: 32, lineHeight: 36, fontFamily: fonts.display, letterSpacing: -0.5 },
  displayLg: { fontSize: 28, lineHeight: 32, fontFamily: fonts.display, letterSpacing: -0.4 },
  headingLg: { fontSize: 22, lineHeight: 28, fontFamily: fonts.display },
  headingMd: { fontSize: 18, lineHeight: 24, fontFamily: fonts.displayMedium },
  headingSm: { fontSize: 16, lineHeight: 22, fontFamily: fonts.semibold },
  bodyLg: { fontSize: 17, lineHeight: 26, fontFamily: fonts.regular },
  bodyMd: { fontSize: 15, lineHeight: 22, fontFamily: fonts.regular },
  bodySm: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  label: { fontSize: 12, lineHeight: 16, fontFamily: fonts.medium, letterSpacing: 0.4 },
  tiny: { fontSize: 11, lineHeight: 14, fontFamily: fonts.medium },
  productName: { fontSize: 14, lineHeight: 19, fontFamily: fonts.semibold },
  price: { fontSize: 16, lineHeight: 20, fontFamily: fonts.bold },
  priceCompare: { fontSize: 12, lineHeight: 16, fontFamily: fonts.regular },
  discount: { fontSize: 12, lineHeight: 16, fontFamily: fonts.semibold },
  button: { fontSize: 15, lineHeight: 20, fontFamily: fonts.semibold },
};

export const shadow = {
  card: Platform.select({
    ios: { shadowColor: '#1A1A1A', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
    android: { elevation: 2 },
    default: {},
  }),
  raised: Platform.select({
    ios: { shadowColor: '#1A1A1A', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
    android: { elevation: 6 },
    default: {},
  }),
} as const;

/** WCAG-friendly minimum touch target. */
export const TOUCH_TARGET = 44;
export const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 } as const;

export const durations = { fast: 120, base: 200, slow: 320 } as const;

export const theme = { colors, space, radius, fonts, typography, shadow };
export type Theme = typeof theme;
