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

  // Until real assets exist, skip this layer entirely —
  // the CSS base gradient + sun glow + haze already read as a premium environment.
  if (!STATION_HALL_ASSETS_READY) return null;

  return (
    <StationHallLayerShell z={STATION_HALL_Z.hallImage} label="hallImage">
      <div className={styles.frame}>
        {/* Desktop composition */}
        <div className="absolute inset-0 hidden lg:block">
          <picture>
            <source srcSet={STATION_HALL_PATHS.desktop.avif} type="image/avif" />
            <Image
              src={STATION_HALL_PATHS.desktop.webp}
              alt="" /* Decorative — screen readers skip */
              fill
              loading="lazy"
              quality={90}
              sizes="100vw"
              className={styles.image}
              data-loaded={loaded ? 'true' : 'false'}
              onLoad={() => setLoaded(true)}
              {...STATION_HALL_DESKTOP_SIZE}
            />
          </picture>
        </div>

        {/* Mobile composition */}
        <div className="absolute inset-0 lg:hidden">
          <picture>
            <source srcSet={STATION_HALL_PATHS.mobile.avif} type="image/avif" />
            <Image
              src={STATION_HALL_PATHS.mobile.webp}
              alt=""
              fill
              loading="lazy"
              quality={88}
              sizes="100vw"
              className={styles.image}
              data-loaded={loaded ? 'true' : 'false'}
              onLoad={() => setLoaded(true)}
              {...STATION_HALL_MOBILE_SIZE}
            />
          </picture>
        </div>
      </div>
    </StationHallLayerShell>
  );
});
