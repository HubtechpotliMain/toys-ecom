'use client';

import { memo } from 'react';
import Link from 'next/link';
import { ArrowRight, Gift, Star } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { PlatformCardMobile } from '@/components/layout/mobile-nav/PlatformCardMobile';
import { mobileNavCard } from '@/components/layout/mobile-nav/MobileNavMotion';
import { GIFT_STATION_LINKS, MOBILE_JOURNEY_PLATFORM_IDS } from '@/lib/mobile-station-nav';
import type { StationPlatform } from '@/lib/mega-menu-stations';
import { cn } from '@/lib/utils';

interface PlatformListProps {
  stations: StationPlatform[];
  onNavigate: () => void;
}

function SectionLink({
  href,
  label,
  onNavigate,
}: {
  href: string;
  label: string;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        'flex min-h-11 items-center justify-between rounded-button px-3 py-2',
        'text-[15px] font-medium text-surface-ink',
        'transition-colors duration-swift hover:bg-surface-mist hover:text-joy-700',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
      )}
    >
      {label}
      <ArrowRight className="h-4 w-4 opacity-40" aria-hidden />
    </Link>
  );
}

function SectionHeader({
  icon: Icon,
  title,
}: {
  icon: typeof Gift;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3 px-2 py-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-joy-50 text-joy-600">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <h3 className="font-display text-[17px] font-bold tracking-tight text-surface-ink">{title}</h3>
    </div>
  );
}

export const PlatformList = memo(function PlatformList({ stations, onNavigate }: PlatformListProps) {
  const reducedMotion = useReducedMotion();
  const journeys = stations.filter((s) =>
    (MOBILE_JOURNEY_PLATFORM_IDS as readonly string[]).includes(s.id),
  );
  const giftStation = stations.find((s) => s.id === 'gift-station');
  const premiumBrands = stations.find((s) => s.id === 'premium-brands');
  const journeyOffset = journeys.length;

  const sectionMotion = (index: number) =>
    reducedMotion
      ? { initial: false, animate: { opacity: 1, y: 0 } }
      : mobileNavCard(index);

  return (
    <div className="px-4 pb-2">
      <div className="rounded-friendly border border-border/25 bg-surface-snow/60 px-1 py-1">
        {journeys.map((platform, index) => (
          <PlatformCardMobile
            key={platform.id}
            platform={platform}
            index={index}
            onNavigate={onNavigate}
            showDivider={index < journeys.length - 1}
          />
        ))}
      </div>

      {giftStation ? (
        <motion.section
          initial={sectionMotion(journeyOffset).initial}
          animate={sectionMotion(journeyOffset).animate}
          className="mt-3 rounded-friendly border border-border/25 bg-surface-snow/60 px-1 py-1"
          aria-label="Gift Station"
        >
          <SectionHeader icon={Gift} title="Gift Station" />
          <div className="mx-2 h-px bg-border/45" aria-hidden />
          <ul className="px-1 pb-1">
            {GIFT_STATION_LINKS.map((link) => (
              <li key={link.href}>
                <SectionLink href={link.href} label={link.label} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </motion.section>
      ) : null}

      {premiumBrands && premiumBrands.collections.length > 0 ? (
        <motion.section
          initial={sectionMotion(journeyOffset + 1).initial}
          animate={sectionMotion(journeyOffset + 1).animate}
          className="mt-3 rounded-friendly border border-border/25 bg-surface-snow/60 px-1 py-1"
          aria-label="Premium Brands"
        >
          <SectionHeader icon={Star} title="Premium Brands" />
          <div className="mx-2 h-px bg-border/45" aria-hidden />
          <ul className="px-1 pb-1">
            {premiumBrands.collections.map((link) => (
              <li key={link.href}>
                <SectionLink href={link.href} label={link.label} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </motion.section>
      ) : null}
    </div>
  );
});
