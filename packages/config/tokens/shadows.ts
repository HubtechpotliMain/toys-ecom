export const shadows = {
  none: 'none',
  sm: '0 1px 2px 0 rgba(26, 26, 26, 0.04)',
  DEFAULT: '0 1px 3px 0 rgba(26, 26, 26, 0.06), 0 1px 2px -1px rgba(26, 26, 26, 0.06)',
  md: '0 4px 6px -1px rgba(26, 26, 26, 0.06), 0 2px 4px -2px rgba(26, 26, 26, 0.06)',
  lg: '0 10px 15px -3px rgba(26, 26, 26, 0.08), 0 4px 6px -4px rgba(26, 26, 26, 0.08)',
  xl: '0 20px 25px -5px rgba(26, 26, 26, 0.08), 0 8px 10px -6px rgba(26, 26, 26, 0.08)',
} as const;

export const elevation = {
  0: shadows.none,
  1: shadows.sm,
  2: shadows.DEFAULT,
  3: shadows.md,
  4: shadows.lg,
  5: shadows.xl,
} as const;
