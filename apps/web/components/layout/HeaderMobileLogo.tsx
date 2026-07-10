'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { HEADER_LOGO_ANIMATION_KEY } from '@/lib/header-constants';
import { headerEaseDelight, headerMotion } from '@/lib/header-motion';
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
    <div className={cn('pointer-events-auto flex items-center justify-center', className)}>
      {mounted ? (
        <motion.div
          initial={shouldFade ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: reducedMotion ? 0 : headerMotion.gentle, ease: headerEaseDelight }}
          className="flex items-center justify-center"
        >
          <BrandLogoLink size="mobile" priority />
        </motion.div>
      ) : (
        <BrandLogoLink size="mobile" priority />
      )}
    </div>
  );
}
