'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { TrustedBrandCard, TrustedBrandsPayload } from '@repo/types';
import { DEFAULT_TRUSTED_BRANDS_CONFIG } from '@repo/types';
import { PremiumDoodles, PremiumTrackDivider, PREMIUM_THEME } from '@/components/content/premium-theme';
import { cn } from '@/lib/utils';

function BrandCard({
  brand,
  showBadge,
  showCta,
  cardWidth,
}: {
  brand: TrustedBrandCard;
  showBadge: boolean;
  showCta: boolean;
  cardWidth: number;
}) {
  const logo = brand.logoDarkUrl || brand.logoUrl || brand.logoLightUrl;

  return (
    <Link
      href={`/brands/${brand.slug}`}
      className="group relative flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-3xl border border-black/5 bg-white/85 px-5 py-6 shadow-soft backdrop-blur-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_12px_32px_rgba(11,18,32,0.12),0_0_0_3px_rgba(255,212,0,0.45)]"
      style={{ width: cardWidth, minHeight: 148 }}
    >
      {showBadge && brand.categoryBadge ? (
        <span className="absolute left-3 top-3 rounded-full bg-[#FFD400]/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#0B1220]">
          {brand.categoryBadge}
        </span>
      ) : null}
      {brand.isOfficialPartner ? (
        <span className="absolute right-3 top-3 text-[10px] font-medium text-[#394150]/80">Official</span>
      ) : null}

      <div className="flex h-12 w-full items-center justify-center transition-transform duration-300 group-hover:scale-110">
        {logo ? (
          <Image
            src={logo}
            alt={brand.name}
            width={120}
            height={48}
            className="max-h-12 w-auto object-contain"
          />
        ) : (
          <span className="font-display text-lg font-bold text-[#0B1220]">{brand.name}</span>
        )}
      </div>

      <p className="mt-3 text-center text-sm font-semibold text-[#0B1220]">{brand.name}</p>
      {brand.isOfficialPartner ? (
        <p className="mt-0.5 text-center text-[11px] text-[#394150]">Official Partner</p>
      ) : null}

      {showCta ? (
        <span className="pointer-events-none mt-2 max-h-0 overflow-hidden text-xs font-semibold text-[#0B1220] opacity-0 transition-all duration-300 group-hover:max-h-6 group-hover:opacity-100">
          Explore {brand.name} →
        </span>
      ) : null}
    </Link>
  );
}

function MarqueeRow({
  brands,
  direction,
  speedSeconds,
  pauseOnHover,
  gap,
  cardWidth,
  showBadge,
  showCta,
}: {
  brands: TrustedBrandCard[];
  direction: 'left' | 'right';
  speedSeconds: number;
  pauseOnHover: boolean;
  gap: number;
  cardWidth: number;
  showBadge: boolean;
  showCta: boolean;
}) {
  const loop = useMemo(() => [...brands, ...brands], [brands]);
  if (!brands.length) return null;

  return (
    <div className={cn('relative overflow-hidden', pauseOnHover && 'group/marquee')}>
      <div
        className={cn(
          'flex w-max will-change-transform',
          direction === 'left' ? 'animate-trusted-marquee-left' : 'animate-trusted-marquee-right',
          pauseOnHover && 'group-hover/marquee:[animation-play-state:paused]',
        )}
        style={{
          gap,
          animationDuration: `${speedSeconds}s`,
        }}
      >
        {loop.map((brand, i) => (
          <BrandCard
            key={`${brand.id}-${i}`}
            brand={brand}
            showBadge={showBadge}
            showCta={showCta}
            cardWidth={cardWidth}
          />
        ))}
      </div>
    </div>
  );
}

export function TrustedBrandsJunction({ data }: { data: TrustedBrandsPayload | null }) {
  const config = data ?? { ...DEFAULT_TRUSTED_BRANDS_CONFIG, row1: [], row2: [] };
  if (!config.enabled) return null;

  const row1 = config.row1 ?? [];
  const row2 = config.dualRow ? (config.row2 ?? []) : [];
  if (!row1.length && !row2.length) return null;

  return (
    <section
      className={cn('relative overflow-hidden', config.padding)}
      style={{
        background: `linear-gradient(180deg, ${PREMIUM_THEME.cream} 0%, ${PREMIUM_THEME.creamAlt} 55%, ${PREMIUM_THEME.creamHero} 100%)`,
        color: PREMIUM_THEME.ink,
      }}
    >
      {config.showDecorations ? <PremiumDoodles /> : null}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(ellipse 60% 40% at 20% 0%, rgba(255,212,0,0.35), transparent 70%), radial-gradient(ellipse 50% 35% at 90% 100%, rgba(255,196,0,0.22), transparent 65%)',
        }}
        aria-hidden
      />

      <div className="container relative z-[1] mx-auto max-w-6xl px-4">
        <PremiumTrackDivider />
        <div className="py-6 text-center md:py-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#394150]">
            🚂 Trusted brands arriving at Khilona Junction
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">{config.heading}</h2>
          {config.subtitle ? (
            <p className="mx-auto mt-3 max-w-2xl text-sm text-[#394150] md:text-base">{config.subtitle}</p>
          ) : null}
        </div>

        <div className="space-y-5 md:space-y-6">
          <MarqueeRow
            brands={row1}
            direction={config.row1Direction}
            speedSeconds={config.speedSeconds}
            pauseOnHover={config.pauseOnHover}
            gap={config.gap}
            cardWidth={config.cardWidth}
            showBadge={config.showBadge}
            showCta={config.showCta}
          />
          {row2.length > 0 ? (
            <MarqueeRow
              brands={row2}
              direction={config.row2Direction}
              speedSeconds={config.speedSeconds + 8}
              pauseOnHover={config.pauseOnHover}
              gap={config.gap}
              cardWidth={config.cardWidth}
              showBadge={config.showBadge}
              showCta={config.showCta}
            />
          ) : null}
        </div>

        <div className="pt-8">
          <PremiumTrackDivider />
        </div>
      </div>
    </section>
  );
}
