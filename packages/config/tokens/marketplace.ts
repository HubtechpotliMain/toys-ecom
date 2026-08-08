/**
 * Marketplace density scale — additive token layer for the FirstCry-inspired
 * storefront redesign (header, search, PLP, product cards, filters).
 *
 * Deliberately NOT merged into the core Tailwind scale (fontSize/spacing/radius):
 * those keys back thousands of existing `text-sm`, `p-4`, `rounded-lg` usages
 * across apps/web AND apps/admin. Everything here is namespaced under `mp`
 * (marketplace) so new dense components opt in explicitly without shifting
 * unrelated UI.
 *
 * Color values are semantic references to Khilona Junction's existing brand
 * tokens (packages/config/tokens/brand-colors.ts, brand-surfaces.ts) — not
 * FirstCry's literal palette. Copying a competitor's scraped hex values would
 * violate the "don't copy proprietary branding" requirement of the redesign brief.
 */

export const mpFontFamily = {
  primary: 'var(--font-sans), Roboto, Arial, sans-serif',
} as const;

/** px values per spec, expressed in rem (16px base) for consistency with the rest of the scale */
export const mpFontSize = {
  xs: '0.625rem', // 10px
  sm: '0.6875rem', // 11px
  md: '0.75rem', // 12px
  lg: '0.8125rem', // 13px
  xl: '0.875rem', // 14px
  '2xl': '0.9375rem', // 15px
  '3xl': '1rem', // 16px
  '4xl': '1.5rem', // 24px
} as const;

export const mpFontWeight = {
  base: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

/** Dense base scale (spec px values), plus semantic multiples of the 8px unit for section-level layout */
export const mpSpacing = {
  1: '0.125rem', // 2px
  2: '0.1875rem', // 3px
  3: '0.3125rem', // 5px
  4: '0.375rem', // 6px
  5: '0.4375rem', // 7px
  6: '0.5rem', // 8px — base unit
  7: '0.625rem', // 10px
  8: '0.6875rem', // 11px
  // semantic multiples of the 8px base unit, for layout regions the dense
  // component scale doesn't reach (section padding, page gutters)
  9: '1rem', // 16px (2x)
  10: '1.5rem', // 24px (3x)
  11: '2rem', // 32px (4x)
  12: '3rem', // 48px (6x)
} as const;

export const mpRadius = {
  xs: '0.1875rem', // 3px
  sm: '0.3125rem', // 5px
  md: '3.125rem', // 50px — pill/rounded-full components (chips, search field)
} as const;

export const mpDuration = {
  instant: '150ms',
  fast: '300ms',
} as const;

/** Semantic color roles → CSS custom property names defined in packages/ui/src/globals.css */
export const mpColorVar = {
  textPrimary: 'var(--mp-color-text-primary)',
  textSecondary: 'var(--mp-color-text-secondary)',
  textTertiary: 'var(--mp-color-text-tertiary)',
  textInverse: 'var(--mp-color-text-inverse)',
  surfaceBase: 'var(--mp-color-surface-base)',
  surfaceMuted: 'var(--mp-color-surface-muted)',
  surfaceRaised: 'var(--mp-color-surface-raised)',
  brandPrimary: 'var(--mp-color-brand-primary)',
  brandSecondary: 'var(--mp-color-brand-secondary)',
  borderDefault: 'var(--mp-color-border-default)',
  borderStrong: 'var(--mp-color-border-strong)',
  success: 'var(--mp-color-success)',
  warning: 'var(--mp-color-warning)',
  error: 'var(--mp-color-error)',
  info: 'var(--mp-color-info)',
} as const;
