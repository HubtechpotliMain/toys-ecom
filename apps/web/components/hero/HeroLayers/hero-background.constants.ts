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
    /**
     * Portrait station before the train parks.
     * Source: `Mobile version before train` webp/png.
     */
    before: {
      webp: '/hero/background-mobile-before.webp',
      png: '/hero/background-mobile-before.png',
    },
    /**
     * After train stop — same after-arrival plate as desktop
     * (`after arrival train`), object-cover on portrait viewport.
     */
    after: {
      webp: '/hero/background-mobile-after.webp',
      png: '/hero/background-mobile-after.png',
    },
    /** @deprecated Prefer mobile.before — aliases the before plate */
    webp: '/hero/background-mobile-before.webp',
    png: '/hero/background-mobile-before.png',
  },
} as const;

/** Source art dimensions — prevents layout shift (before + after matched) */
export const HERO_BACKGROUND_DESKTOP = { width: 1672, height: 941 } as const;
export const HERO_BACKGROUND_MOBILE = { width: 941, height: 1672 } as const;
