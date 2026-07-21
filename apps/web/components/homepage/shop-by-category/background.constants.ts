/**
 * Shop by Category — production railway-station background assets.
 * Lives in /public/Shop by category background/
 */

export const SBC_BACKGROUND_PATHS = {
  desktop: {
    webp: '/Shop%20by%20category%20background/desktop.webp',
    png: '/Shop%20by%20category%20background/desktop.png',
  },
  mobile: {
    webp: '/Shop%20by%20category%20background/mobile.webp',
    png: '/Shop%20by%20category%20background/mobile.png',
  },
} as const;

/** Intrinsic sizes — prevent CLS while the CSS cover frame fills the section. */
export const SBC_BACKGROUND_DESKTOP_SIZE = { width: 1586, height: 992 } as const;
export const SBC_BACKGROUND_MOBILE_SIZE = { width: 841, height: 1870 } as const;
