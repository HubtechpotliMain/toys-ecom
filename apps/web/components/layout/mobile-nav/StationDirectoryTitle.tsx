'use client';

import { motion } from 'framer-motion';
import { mobileNavFade } from '@/components/layout/mobile-nav/MobileNavMotion';

export function StationDirectoryTitle() {
  return (
    <motion.div
      initial={mobileNavFade.initial}
      animate={mobileNavFade.animate}
      className="px-4 pt-5 pb-2"
    >
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-joy-600">
        Station Directory
      </h2>
      <div className="mt-3 h-px bg-gradient-to-r from-joy-300/60 via-border/40 to-transparent" aria-hidden />
    </motion.div>
  );
}
