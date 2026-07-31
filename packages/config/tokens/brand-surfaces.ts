import { neutral, semanticDark, semanticLight } from './colors';

export const surfaces = {
  light: {
    /** Warm cream page background (storefront) */
    cloud: '#FAF6EE',
    /** Soft cream band / premium moments */
    cream: '#FFF8DC',
    creamMuted: '#FFF7CC',
    snow: '#FFFFFF',
    mist: '#F5F1E8',
    ink: '#111827',
    inkMuted: '#6B7280',
    border: neutral[200],
    glass: semanticLight.glass,
  },
  dark: {
    midnight: semanticDark.bg,
    snow: semanticDark.surface,
    mist: '#141414',
    ink: semanticDark.text,
    inkMuted: semanticDark.textMuted,
    border: semanticDark.border,
    glass: semanticDark.glass,
  },
} as const;
