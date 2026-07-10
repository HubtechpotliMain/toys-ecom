'use client';

import { memo } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { mobileNavCard } from '@/components/layout/mobile-nav/MobileNavMotion';
import { MOBILE_PLATFORM_ICONS } from '@/lib/mobile-station-nav';
import type { StationPlatform } from '@/lib/mega-menu-stations';
import { cn } from '@/lib/utils';

interface PlatformCardMobileProps {
  platform: StationPlatform;
  index: number;
  onNavigate: () => void;
  showDivider?: boolean;
}

export const PlatformCardMobile = memo(function PlatformCardMobile({
  platform,
  index,
  onNavigate,
  showDivider = true,
}: PlatformCardMobileProps) {
  const reducedMotion = useReducedMotion();
  const Icon = MOBILE_PLATFORM_ICONS[platform.id] ?? ArrowRight;
  const motionProps = reducedMotion
    ? { initial: false, animate: { opacity: 1, y: 0 } }
    : mobileNavCard(index);

  return (
    <motion.div initial={motionProps.initial} animate={motionProps.animate}>
      <Link
        href={platform.ctaHref}
        onClick={onNavigate}
        className={cn(
          'group flex min-h-11 items-center gap-3 rounded-button px-2 py-3',
          'transition-[background-color,box-shadow] duration-swift',
          'hover:bg-joy-50/50 hover:shadow-[0_0_0_1px_hsl(var(--joy-300)/0.35)]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
        )}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-joy-50 text-joy-600 transition-colors duration-swift group-hover:bg-joy-100">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
        </span>
        <span className="min-w-0 flex-1 font-display text-[17px] font-bold tracking-tight text-surface-ink">
          {platform.title}
        </span>
        <ArrowRight
          className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-[transform,color,opacity] duration-swift group-hover:translate-x-0.5 group-hover:text-joy-700 group-hover:opacity-100"
          aria-hidden
        />
      </Link>
      {showDivider ? <div className="mx-2 h-px bg-border/45" aria-hidden /> : null}
    </motion.div>
  );
});
