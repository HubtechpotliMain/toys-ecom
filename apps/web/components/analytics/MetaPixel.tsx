'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { trackPageView } from '@/lib/analytics/events';

/**
 * Meta PageView for client-side navigations. The first page load's PageView
 * is sent by the consent bootstrap when the pixel starts, so this skips the
 * initial render and reports each later route change once. Without marketing
 * consent the call is dropped.
 */
export function MetaPixel() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    trackPageView();
  }, [pathname]);

  return null;
}
