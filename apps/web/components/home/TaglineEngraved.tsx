'use client';

import { motion } from 'framer-motion';
import { brandEasing } from '@repo/config/tokens';
import { cn } from '@/lib/utils';

const EASE = brandEasing.delight;
const STATION_GOLD = '#F5D58A';

type TaglineEngravedProps = {
  animate?: boolean;
  delay?: number;
  /** Perspective tilt when placed on station architecture */
  architectural?: boolean;
  className?: string;
};

export function TaglineEngraved({
  animate = true,
  delay = 0,
  architectural = false,
  className,
}: TaglineEngravedProps) {
  const content = (
    <div
      className={cn(
        'flex w-full max-w-[min(100%,18rem)] flex-col items-center sm:max-w-[20rem] lg:max-w-[22rem]',
        className,
      )}
      style={
        architectural
          ? {
              transform: 'perspective(900px) rotateX(2.5deg) rotateY(-2deg)',
              transformOrigin: 'center center',
            }
          : undefined
      }
    >
      <span className="h-px w-full bg-[#F5D58A]/50" aria-hidden />
      <p
        className="whitespace-nowrap py-2.5 font-signature text-[10px] font-semibold uppercase tracking-[0.12em] sm:text-[11px] lg:py-3 lg:text-xs"
        style={{
          color: STATION_GOLD,
          fontStyle: 'oblique 4deg',
          textShadow: '0 1px 12px rgba(0,0,0,0.28), 0 0 1px rgba(0,0,0,0.18)',
        }}
      >
        The Station of Joy
      </p>
      <span className="h-px w-full bg-[#F5D58A]/50" aria-hidden />
    </div>
  );

  if (!animate) {
    return content;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay, ease: EASE }}
    >
      {content}
    </motion.div>
  );
}
