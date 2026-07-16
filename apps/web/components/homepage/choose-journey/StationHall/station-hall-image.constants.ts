/**
 * Station Hall — image asset paths and source dimensions.
 *
 * Layer 2: The station hall artwork lives here.
 * When production assets are ready, replace the placeholder paths with
 * real AVIF/WebP files dropped into /public/station-hall/.
 *
 * Architecture (from user spec):
 *   Layer 1: CSS cream-to-gold gradient          ← StationHallBaseLayer
 *   Layer 2: Station hall image (AVIF/WebP)       ← StationHallImageLayer  (this file)
 *   Layer 3: Sunlight overlay (CSS radials)       ← StationHallSunGlowLayer
 *   Layer 4: Dust particles (React/CSS)           ← StationHallDustLayer
 *   Layer 5: React content (heading + cards)      ← rendered by ChooseJourneySection
 */

export const STATION_HALL_PATHS = {
  desktop: {
    /** Primary: AVIF (best compression, modern browsers) */
    avif: '/station-hall/hall-desktop.avif',
    /** Fallback: WebP (broad browser support) */
    webp: '/station-hall/hall-desktop.webp',
  },
  mobile: {
    avif: '/station-hall/hall-mobile.avif',
    webp: '/station-hall/hall-mobile.webp',
  },
} as const;

/**
 * Source art dimensions — prevents CLS (Cumulative Layout Shift).
 * Update these when real assets are produced.
 *
 * Desktop composition: wide 16:9-ish, station hall interior.
 * Mobile composition: portrait 9:16, vertically cropped hall.
 */
export const STATION_HALL_DESKTOP_SIZE = { width: 1920, height: 1080 } as const;
export const STATION_HALL_MOBILE_SIZE  = { width: 1080, height: 1920 } as const;

/**
 * Flag that controls whether the real image layer is rendered.
 *
 * Set to `true` once production station hall assets land in /public/station-hall/.
 * While `false`, the image layer is skipped — the pure-CSS layers still render
 * a fully atmospheric environment.
 */
export const STATION_HALL_ASSETS_READY = false;
