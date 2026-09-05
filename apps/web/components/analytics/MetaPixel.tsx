'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { META_PIXEL_ID, ensureFbq, fbqPageView, ownsPixelLoader } from '@/lib/meta-pixel';

/**
 * Boots the Meta Pixel (stub + loader + init + first PageView, see
 * ensureFbq) as soon as the layout hydrates and fires PageView on every
 * client-side navigation. The bootstrap is idempotent, so a product page's
 * ViewContent effect calling it first is fine — whichever runs first wins,
 * the rest queue behind the loader.
 */
export function MetaPixel() {
  const pathname = usePathname();
  const search = useSearchParams();
  const first = useRef(true);

  useEffect(() => {
    ensureFbq();
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false; // the first PageView is sent by whoever registered the pixel
      return;
    }
    // GTM's Meta tag handles navigation PageViews when it owns the pixel.
    if (ownsPixelLoader()) fbqPageView();
  }, [pathname, search]);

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
