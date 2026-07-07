import { neutral, semanticDark, semanticLight } from './colors';

export const surfaces = {
  light: {
    cloud: neutral[50],
    snow: '#FFFFFF',
    mist: neutral[100],
    ink: neutral[900],
    inkMuted: neutral[500],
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
