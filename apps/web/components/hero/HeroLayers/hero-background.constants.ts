/** Hero station environment — desktop / mobile compositions */

export const HERO_BACKGROUND_PATHS = {
  desktop: {
    /**
     * Empty station — shown until the train parks.
     * Kept as `webp`/`png` aliases for any legacy single-plate callers.
     */
    before: {
      webp: '/hero/background-desktop-before.webp',
      png: '/hero/background-desktop-before.png',
    },
    /** Toys on the platform — crossfaded in after train stop */
    after: {
      webp: '/hero/background-desktop-after.webp',
      png: '/hero/background-desktop-after.png',
    },
    /** @deprecated Prefer desktop.before — aliases the before plate */
    webp: '/hero/background-desktop-before.webp',
    png: '/hero/background-desktop-before.png',
  },
  mobile: {
    webp: '/hero/background-mobile.webp',
    png: '/hero/background-mobile.png',
  },
} as const;

/** Source art dimensions — prevents layout shift (before + after matched) */
export const HERO_BACKGROUND_DESKTOP = { width: 1672, height: 941 } as const;
export const HERO_BACKGROUND_MOBILE = { width: 941, height: 1672 } as const;
