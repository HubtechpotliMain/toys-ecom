'use client';

import { useEffect } from 'react';
import { META_PIXEL_ID, ensureFbq } from '@/lib/meta-pixel';

/**
 * Lets the GTM-owned Meta Pixel become available after the layout hydrates.
 * Conversion events queue until it is ready; GTM owns PageView tracking.
 */
export function MetaPixel() {
  useEffect(() => {
    ensureFbq();
  }, []);

  if (!META_PIXEL_ID) return null;

  return (
    <noscript>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        height="1"
        width="1"
        style={{ display: 'none' }}
        alt=""
        src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
      />
    </noscript>
  );
}
