/** Official Khilona Junction logo — single source of truth for storefront */

export const BRAND_LOGO_ALT = 'Khilona Junction — The Station of Joy';

export const BRAND_LOGO_HOME_ARIA = 'Go to Homepage';

export const BRAND_LOGO_PATHS = {
  avif: '/branding/logo.avif',
  webp: '/branding/logo.webp',
  png: '/branding/logo.png',
  appleTouchIcon: '/branding/apple-touch-icon.png',
  favicon: '/branding/favicon.ico',
  manifest: '/branding/site.webmanifest',
  ogImage: '/branding/logo-og.png',
} as const;

/** Intrinsic dimensions of logo-og.png (1200×566) — the header logo files are 480×226 */
export const BRAND_LOGO_INTRINSIC = {
  width: 1200,
  height: 566,
} as const;

const ASPECT = BRAND_LOGO_INTRINSIC.width / BRAND_LOGO_INTRINSIC.height;

export const BRAND_LOGO_DISPLAY = {
  desktop: { height: 50, width: Math.round(50 * ASPECT) },
  mobile: { height: 42, width: Math.round(42 * ASPECT) },
} as const;

export function brandLogoDimensions(heightPx: number) {
  return {
    height: heightPx,
    width: Math.round(heightPx * ASPECT),
  };
}
