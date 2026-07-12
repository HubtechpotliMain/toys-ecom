/** Hero station environment — desktop / mobile compositions */

export const HERO_BACKGROUND_PATHS = {
  desktop: {
    /** Primary delivery format (LCP) */
    webp: '/hero/background-desktop.webp',
    /** Fallback for browsers without WebP */
    png: '/hero/background-desktop.png',
  },
  mobile: {
    webp: '/hero/background-mobile.webp',
    png: '/hero/background-mobile.png',
  },
} as const;

/** Source art dimensions — prevents layout shift */
export const HERO_BACKGROUND_DESKTOP = { width: 1672, height: 941 } as const;
export const HERO_BACKGROUND_MOBILE = { width: 941, height: 1672 } as const;
