'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TrustedBrandCard, TrustedBrandsPayload } from '@repo/types';
import { DEFAULT_TRUSTED_BRANDS_CONFIG } from '@repo/types';
import { PremiumDoodles, PremiumTrackDivider, PREMIUM_THEME } from '@/components/content/premium-theme';
import { cn } from '@/lib/utils';

const ACCENT_FALLBACKS = [
  '#E30613', // LEGO red
  '#FF6A00', // Hot Wheels orange
  '#E91E8C', // Barbie pink
  '#0072CE', // Mattel blue
  '#FFB300', // Funskool gold
  '#5C2D91', // Hasbro purple
  '#00A651', // Fisher-Price green
  '#111111', // Nerf dark
];

function brandAccent(brand: TrustedBrandCard): string {
  if (brand.brandColor && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(brand.brandColor)) {
    return brand.brandColor;
  }
  let hash = 0;
  for (let i = 0; i < brand.name.length; i++) hash = (hash + brand.name.charCodeAt(i) * (i + 1)) % 997;
  return ACCENT_FALLBACKS[hash % ACCENT_FALLBACKS.length]!;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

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
  const accent = brandAccent(brand);
  const { r, g, b } = hexToRgb(accent);
  const badge = brand.categoryBadge || (brand.isOfficialPartner ? 'Official' : null);

  return (
    <Link
      href={`/brands/${brand.slug}`}
      className="group relative flex shrink-0 flex-col overflow-hidden rounded-[24px] border border-black/[0.06] bg-white/90 shadow-[0_8px_24px_rgba(11,18,32,0.06)] backdrop-blur-md transition-all duration-300 ease-out hover:-translate-y-2 hover:border-[#FFD400] hover:shadow-[0_18px_40px_rgba(11,18,32,0.14),0_0_0_3px_rgba(255,212,0,0.55)]"
      style={{
        width: cardWidth,
        minHeight: 188,
        backgroundImage: `linear-gradient(165deg, rgba(${r},${g},${b},0.14) 0%, rgba(255,255,255,0.96) 42%, #fff 100%)`,
      }}
    >
      <span
        className="absolute inset-x-0 top-0 h-1.5 opacity-90 transition-opacity group-hover:opacity-100"
        style={{ background: `linear-gradient(90deg, ${accent}, ${PREMIUM_THEME.gold})` }}
        aria-hidden
      />

      {showBadge && badge ? (
        <span className="absolute left-3 top-3 z-[1] rounded-full bg-[#0B1220]/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          {badge}
        </span>
      ) : null}

      <div className="flex flex-1 flex-col items-center justify-center px-5 pb-4 pt-8">
        <div className="flex h-14 w-full items-center justify-center transition-transform duration-300 group-hover:scale-110">
          {logo ? (
            <Image
              src={logo}
              alt={brand.name}
              width={140}
              height={56}
              className="max-h-14 w-auto object-contain drop-shadow-sm"
            />
          ) : (
            <span className="font-display text-xl font-bold tracking-tight text-[#0B1220]">
              {brand.name}
            </span>
          )}
        </div>

        <p className="mt-4 text-center font-display text-base font-bold tracking-tight text-[#0B1220]">
          {brand.name}
        </p>
        <p className="mt-1 line-clamp-2 min-h-[2.25rem] text-center text-xs leading-snug text-[#394150]">
          {brand.tagline || 'Play favourites'}
        </p>

        {showCta ? (
          <span
            className="mt-3 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold text-[#0B1220] opacity-0 translate-y-1 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100"
            style={{ backgroundColor: PREMIUM_THEME.gold }}
          >
            Explore →
          </span>
        ) : null}
      </div>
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
  paused,
}: {
  brands: TrustedBrandCard[];
  direction: 'left' | 'right';
  speedSeconds: number;
  pauseOnHover: boolean;
  gap: number;
  cardWidth: number;
  showBadge: boolean;
  showCta: boolean;
  paused: boolean;
}) {
  // Triple for wider viewports so the loop never gaps
  const loop = useMemo(() => [...brands, ...brands, ...brands], [brands]);
  if (!brands.length) return null;

  return (
    <div
      className={cn(
        'relative overflow-hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        pauseOnHover && 'group/marquee',
      )}
    >
      <div
        className={cn(
          'flex w-max will-change-transform',
          direction === 'left' ? 'animate-trusted-marquee-left' : 'animate-trusted-marquee-right',
          pauseOnHover && 'group-hover/marquee:[animation-play-state:paused]',
          paused && '[animation-play-state:paused]',
        )}
        style={{ gap, animationDuration: `${speedSeconds}s` }}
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

function FloatingToys() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.07]" aria-hidden>
      <span className="absolute left-[6%] top-[18%] text-3xl">⭐</span>
      <span className="absolute right-[8%] top-[22%] text-3xl">🧸</span>
      <span className="absolute bottom-[18%] left-[12%] text-3xl">🚂</span>
      <span className="absolute bottom-[14%] right-[14%] text-3xl">🎈</span>
      <span className="absolute left-[48%] top-[8%] text-2xl">⭐</span>
      <span className="absolute right-[40%] bottom-[8%] text-2xl">🚂</span>
    </div>
  );
}

function brandsToPayload(
  brands: Array<{
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    description?: string | null;
  }>,
): TrustedBrandsPayload {
  const cards: TrustedBrandCard[] = brands.slice(0, 12).map((b, i) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    logoUrl: b.logoUrl ?? null,
    logoDarkUrl: null,
    logoLightUrl: null,
    brandColor: null,
    categoryBadge: null,
    isOfficialPartner: false,
    tagline: b.description?.replace(/<[^>]+>/g, ' ').trim().slice(0, 60) || 'Play favourites',
    sortOrder: i,
  }));
  const mid = Math.ceil(cards.length / 2);
  return {
    ...DEFAULT_TRUSTED_BRANDS_CONFIG,
    row1: cards.slice(0, mid),
    row2: cards.slice(mid),
  };
}

export function TrustedBrandsJunction({
  data,
  fallbackBrands,
}: {
  data: TrustedBrandsPayload | null;
  fallbackBrands?: Array<{
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    description?: string | null;
  }>;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);

  const config = useMemo(() => {
    if (data?.enabled && ((data.row1?.length ?? 0) > 0 || (data.row2?.length ?? 0) > 0)) {
      return data;
    }
    if (fallbackBrands?.length) return brandsToPayload(fallbackBrands);
    return data ?? { ...DEFAULT_TRUSTED_BRANDS_CONFIG, row1: [], row2: [] };
  }, [data, fallbackBrands]);

  const row1 = config.row1 ?? [];
  const row2 = config.dualRow ? (config.row2 ?? []) : [];

  const nudge = useCallback((dir: 1 | -1) => {
    setPaused(true);
    window.setTimeout(() => setPaused(false), 2200);
    sectionRef.current?.dispatchEvent(new CustomEvent('trusted-nudge', { detail: dir }));
  }, []);

  const onWheel = useCallback(
    (e: React.WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        e.preventDefault();
        setPaused(true);
        window.setTimeout(() => setPaused(false), 1500);
      }
    },
    [],
  );

  if (!config.enabled) return null;
  if (!row1.length && !row2.length) return null;

  const brandCount = row1.length + row2.length;

  return (
    <section
      ref={sectionRef}
      className={cn('relative overflow-hidden', config.padding)}
      style={{
        background: `linear-gradient(180deg, ${PREMIUM_THEME.cream} 0%, ${PREMIUM_THEME.creamAlt} 48%, ${PREMIUM_THEME.creamHero} 100%)`,
        color: PREMIUM_THEME.ink,
      }}
      onWheel={onWheel}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => window.setTimeout(() => setPaused(false), 800)}
    >
      {config.showDecorations ? (
        <>
          <PremiumDoodles />
          <FloatingToys />
        </>
      ) : null}
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          background:
            'radial-gradient(ellipse 55% 40% at 15% 0%, rgba(255,212,0,0.4), transparent 70%), radial-gradient(ellipse 45% 35% at 90% 100%, rgba(255,196,0,0.28), transparent 65%)',
        }}
        aria-hidden
      />

      <div className="container relative z-[1] mx-auto max-w-6xl px-4">
        <PremiumTrackDivider />

        <div className="flex flex-col items-center gap-4 py-8 text-center md:flex-row md:items-end md:justify-between md:text-left md:py-10">
          <div className="max-w-2xl">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#394150]">
              🚂 Trusted brands arriving at Khilona Junction
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl lg:text-5xl">
              {config.heading}
            </h2>
            {config.subtitle ? (
              <p className="mt-3 text-sm text-[#394150] md:text-base">{config.subtitle}</p>
            ) : null}
          </div>
          <Link
            href="/brands"
            className="inline-flex items-center gap-1 rounded-full border-2 border-[#0B1220]/15 bg-white/70 px-5 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:border-[#FFD400] hover:bg-[#FFD400]"
          >
            View All →
          </Link>
        </div>
      </div>

      <div className="group/section relative z-[1]">
        <div className="pointer-events-none absolute inset-y-0 left-2 z-10 hidden items-center md:flex md:opacity-0 md:transition-opacity md:group-hover/section:pointer-events-auto md:group-hover/section:opacity-100">
          <button
            type="button"
            aria-label="Pause and nudge brands left"
            onClick={() => nudge(-1)}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#0B1220]/15 bg-white/90 text-[#0B1220] shadow-soft backdrop-blur transition hover:border-[#FFD400] hover:bg-[#FFD400]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-2 z-10 hidden items-center md:flex md:opacity-0 md:transition-opacity md:group-hover/section:pointer-events-auto md:group-hover/section:opacity-100">
          <button
            type="button"
            aria-label="Pause and nudge brands right"
            onClick={() => nudge(1)}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#0B1220]/15 bg-white/90 text-[#0B1220] shadow-soft backdrop-blur transition hover:border-[#FFD400] hover:bg-[#FFD400]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 md:space-y-7 px-0 sm:px-2">
          <MarqueeRow
            brands={row1}
            direction={config.row1Direction}
            speedSeconds={config.speedSeconds}
            pauseOnHover={config.pauseOnHover}
            gap={config.gap}
            cardWidth={Math.max(config.cardWidth, 180)}
            showBadge={config.showBadge}
            showCta={config.showCta}
            paused={paused}
          />
          {row2.length > 0 ? (
            <MarqueeRow
              brands={row2}
              direction={config.row2Direction}
              speedSeconds={config.speedSeconds + 15}
              pauseOnHover={config.pauseOnHover}
              gap={config.gap}
              cardWidth={Math.max(config.cardWidth, 180)}
              showBadge={config.showBadge}
              showCta={config.showCta}
              paused={paused}
            />
          ) : null}
        </div>
      </div>

      <div className="container relative z-[1] mx-auto max-w-6xl px-4 pt-10 pb-2">
        <PremiumTrackDivider />
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="font-display text-xl font-bold text-[#0B1220] md:text-2xl">
            Explore {Math.max(brandCount, 12)}+ Trusted Brands
          </p>
          <Link
            href="/brands"
            className="inline-flex rounded-full bg-[#0B1220] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#161f2e]"
          >
            View All Brands
          </Link>
        </div>
      </div>
    </section>
  );
}
