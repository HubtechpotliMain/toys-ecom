import { memo } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import {
  STATION_HALL_PATHS,
  STATION_HALL_ASSETS_READY,
} from './station-hall-image.constants';
import styles from './station-hall-image.module.css';

/**
 * Layer 1 — Station Hall Image (WebP)
 *
 * Renders the production station hall artwork as the environmental backdrop.
 * Controlled by the `STATION_HALL_ASSETS_READY` flag:
 *
 *   false → Layer skipped entirely; the section fallback color remains.
 *   true  → Renders the production WebP station hall artwork.
 *
 * Performance strategy:
 *   • loading="lazy" — below the fold; no LCP impact.
 *   • The <picture> tag selects the purpose-built desktop/mobile WebP.
 *   • Explicit intrinsic dimensions and an absolute frame prevent layout shift.
 */
export const StationHallImageLayer = memo(function StationHallImageLayer() {
  if (!STATION_HALL_ASSETS_READY) return null;

  return (
    <StationHallLayerShell z={STATION_HALL_Z.hallImage} label="hallImage">
      <div className={styles.frame}>
        <picture className="absolute inset-0 block h-full w-full">
          <source
            media="(min-width: 1024px)"
            srcSet={STATION_HALL_PATHS.desktop.webp}
            type="image/webp"
          />
          <source
            media="(max-width: 1023px)"
            srcSet={STATION_HALL_PATHS.mobile.webp}
            type="image/webp"
          />
          <img
            src={STATION_HALL_PATHS.desktop.webp}
            alt=""
            width={1920}
            height={1080}
            loading="lazy"
            decoding="async"
            className={styles.image}
          />
        </picture>
      </div>
    </StationHallLayerShell>
  );
});
