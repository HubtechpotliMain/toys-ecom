'use client';

import { memo, useState } from 'react';
import Image from 'next/image';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import {
  STATION_HALL_PATHS,
  STATION_HALL_ASSETS_READY,
  STATION_HALL_DESKTOP_SIZE,
  STATION_HALL_MOBILE_SIZE,
} from './station-hall-image.constants';
import styles from './station-hall-image.module.css';

/**
 * Layer 2 — Station Hall Image (AVIF / WebP)
 *
 * Renders a luxury European railway station interior photograph as the
 * environmental backdrop. Controlled by the `STATION_HALL_ASSETS_READY` flag:
 *
 *   false (default) → Layer skipped entirely; pure CSS layers form the environment.
 *   true            → Renders the real AVIF/WebP station hall artwork.
 *
 * When the image is ready:
 *   • Desktop: wide landscape composition — pillars frame left & right,
 *              floor visible, ceiling vaulted, center empty.
 *   • Mobile:  portrait composition — ceiling arch prominent, pillars at edges.
 *
 * Performance strategy:
 *   • loading="lazy" — below the fold; no LCP impact.
 *   • The <picture> tag lets the browser choose AVIF over WebP automatically.
 *   • Dimensions are declared to prevent CLS.
 *   • opacity fades in on load to avoid a jarring image pop.
 */
export const StationHallImageLayer = memo(function StationHallImageLayer() {
  const [loaded, setLoaded] = useState(false);

  // Until real assets exist, skip this layer entirely
  if (!STATION_HALL_ASSETS_READY) return null;

  return (
    <StationHallLayerShell z={STATION_HALL_Z.hallImage} label="hallImage">
      <div className={styles.frame}>
        <picture className="absolute inset-0 block w-full h-full">
          {/* Desktop WebP (Primary) */}
          <source
            media="(min-width: 1024px)"
            srcSet={STATION_HALL_PATHS.desktop.webp}
            type="image/webp"
          />
          {/* Desktop PNG (Fallback) */}
          <source
            media="(min-width: 1024px)"
            srcSet={STATION_HALL_PATHS.desktop.png}
            type="image/png"
          />
          {/* Mobile WebP (Primary) */}
          <source
            media="(max-width: 1023px)"
            srcSet={STATION_HALL_PATHS.mobile.webp}
            type="image/webp"
          />
          {/* Mobile PNG (Fallback) */}
          <source
            media="(max-width: 1023px)"
            srcSet={STATION_HALL_PATHS.mobile.png}
            type="image/png"
          />
          {/* Default fallback img */}
          <img
            src={STATION_HALL_PATHS.desktop.webp}
            alt=""
            loading="lazy"
            className={styles.image}
            onLoad={() => setLoaded(true)}
            data-loaded={loaded ? 'true' : 'false'}
          />
        </picture>
      </div>
    </StationHallLayerShell>
  );
});
