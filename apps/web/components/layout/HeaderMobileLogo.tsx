'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { HEADER_LOGO_ANIMATION_KEY } from '@/lib/header-constants';
import { headerEaseDelight, headerMotion } from '@/lib/header-motion';
import { SITE_NAME } from '@/lib/navigation';
import { cn } from '@/lib/utils';

interface HeaderMobileLogoProps {
  className?: string;
}

export function HeaderMobileLogo({ className }: HeaderMobileLogoProps) {
  const reducedMotion = useReducedMotion();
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

  const shouldFade = mounted && playFade && !reducedMotion;

  return (
    <Link
      href="/"
      className={cn(
        'pointer-events-auto flex items-center justify-center',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2 rounded-button',
        className,
      )}
      aria-label={SITE_NAME}
    >
      {mounted ? (
        <motion.div
          initial={shouldFade ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: reducedMotion ? 0 : headerMotion.gentle, ease: headerEaseDelight }}
          className="flex items-center justify-center"
        >
          <BrandLogo className="h-10 w-auto max-h-10 sm:max-h-11" />
        </motion.div>
      ) : (
        <BrandLogo className="h-10 w-auto max-h-10 sm:max-h-11" />
      )}
    </Link>
  );
}
