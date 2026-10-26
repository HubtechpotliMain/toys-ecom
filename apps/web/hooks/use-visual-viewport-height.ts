'use client';

import { useEffect, useState } from 'react';

/**
 * Height of the part of the screen the shopper can actually see — excluding
 * the on-screen keyboard — while `active`.
 *
 * `100dvh` tracks browser toolbars but not the keyboard on iOS Safari (and
 * only with `interactive-widget=resizes-content` on Android Chrome, which
 * would change every form on the site). A full-screen panel sized to
 * `visualViewport.height` keeps its last suggestion reachable above the
 * keyboard on both. Returns null where the API is missing; callers fall back
 * to `100dvh`.
 */
export function useVisualViewportHeight(active: boolean): number | null {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || !window.visualViewport) {
      setHeight(null);
      return;
    }
    const vv = window.visualViewport;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setHeight(Math.round(vv.height)));
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [active]);

  return height;
}
