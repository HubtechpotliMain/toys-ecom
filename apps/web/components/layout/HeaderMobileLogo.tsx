'use client';

import { useEffect, useState } from 'react';
import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { HEADER_LOGO_ANIMATION_KEY } from '@/lib/header-constants';
import { cn } from '@/lib/utils';

interface HeaderMobileLogoProps {
  className?: string;
}

/**
 * Fades the logo in once per session.
 *
 * The fade was a framer-motion element, and this component is on the
 * statically-imported header path — so the animation library shipped in the
 * shared layout chunk of every route to play one opacity transition. A CSS
 * animation does the same thing, and `motion-reduce:animate-none` covers the
 * preference `useReducedMotion()` was reading.
 *
 * The mounted gate is kept: the sessionStorage read cannot happen during SSR,
 * and rendering the animated variant before it resolves would either play the
 * fade on every navigation or mismatch the server markup.
 */
export function HeaderMobileLogo({ className }: HeaderMobileLogoProps) {
  const [mounted, setMounted] = useState(false);
  const [playFade, setPlayFade] = useState(false);

  useEffect(() => {
    const seen = sessionStorage.getItem(HEADER_LOGO_ANIMATION_KEY);
    setPlayFade(!seen);
    if (!seen) {
      sessionStorage.setItem(HEADER_LOGO_ANIMATION_KEY, '1');
    }
    setMounted(true);
  }, []);

  return (
    <div className={cn('pointer-events-auto flex items-center justify-center', className)}>
      <div
        className={cn(
          'flex items-center justify-center',
          mounted && playFade && 'animate-logo-fade motion-reduce:animate-none',
        )}
      >
        <BrandLogoLink size="mobile" priority />
      </div>
    </div>
  );
}
