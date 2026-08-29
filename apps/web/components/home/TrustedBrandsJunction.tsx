'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { TrustedBrandCard, TrustedBrandsPayload } from '@repo/types';
import { DEFAULT_TRUSTED_BRANDS_CONFIG } from '@repo/types';
import { PremiumTrackDivider } from '@/components/content/premium-theme';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

const CARD_W = 220;
const CARD_H = 190;

const ACCENT_FALLBACKS: Record<string, string> = {
  lego: '#E30613',
  barbie: '#E91E8C',
  'hot wheels': '#FF6A00',
  hotwheels: '#FF6A00',
  mattel: '#0072CE',
  hasbro: '#0072CE',
  funskool: '#E30613',
  nerf: '#FF6A00',
  'fisher-price': '#00A651',
  'fisher price': '#00A651',
  skillmatics: '#5C2D91',
};

const ACCENT_HASH = [
  '#E30613',
  '#FF6A00',
  '#E91E8C',
  '#0072CE',
  '#5C2D91',
  '#00A651',
  '#111111',
  '#FFB300',
];

function brandAccent(brand: TrustedBrandCard): string {
  if (brand.brandColor && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(brand.brandColor)) {
    return brand.brandColor;
  }
  const key = brand.name.trim().toLowerCase();
  if (ACCENT_FALLBACKS[key]) return ACCENT_FALLBACKS[key]!;
  let hash = 0;
  for (let i = 0; i < brand.name.length; i++) hash = (hash + brand.name.charCodeAt(i) * (i + 1)) % 997;
  return ACCENT_HASH[hash % ACCENT_HASH.length]!;
}

function displayTagline(brand: TrustedBrandCard): string {
  const raw = brand.tagline?.trim();
  if (!raw) return 'Premium Toy Brand';
  if (raw.toLowerCase() === brand.name.toLowerCase()) return 'Premium Toy Brand';
  if (/^play favourites$/i.test(raw)) return 'Premium Toy Brand';
  return raw.length > 36 ? `${raw.slice(0, 34)}…` : raw;
}

function BrandCard({ brand }: { brand: TrustedBrandCard }) {
  const logo = brand.logoDarkUrl || brand.logoUrl || brand.logoLightUrl;
  const accent = brandAccent(brand);

  return (
    <Link
      href={`/brands/${brand.slug}`}
      aria-label={`Explore ${brand.name}`}
      className={cn(
        'group relative flex shrink-0 flex-col overflow-hidden rounded-2xl bg-white',
        'border border-black/[0.05] shadow-[0_6px_18px_rgba(11,18,32,0.06)]',
        'transition-[transform,box-shadow,border-color] duration-300 ease-out',
        'hover:-translate-y-1.5 hover:border-[color:var(--brand-accent)]',
        'hover:shadow-[0_16px_36px_rgba(11,18,32,0.12),0_0_0_3px_color-mix(in_srgb,var(--brand-accent)_35%,transparent)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD400] focus-visible:ring-offset-2',
      )}
      style={{
        width: CARD_W,
        height: CARD_H,
        ['--brand-accent' as string]: accent,
      }}
    >
      {/* Brand-colored top border */}
      <span
        className="absolute inset-x-0 top-0 z-[1] h-[3px] transition-[height,box-shadow] duration-300 group-hover:h-1 group-hover:shadow-[0_0_12px_var(--brand-accent)]"
        style={{ backgroundColor: accent }}
        aria-hidden
      />

      <div className="flex h-full flex-col items-center px-4 pb-4 pt-6">
        <div className="flex h-12 w-full items-center justify-center transition-transform duration-300 ease-out group-hover:scale-110">
          {logo ? (
            <Image
              src={logo}
              alt=""
              width={140}
              height={48}
              className="max-h-12 w-auto object-contain"
              style={{ maxHeight: 48 }}
              unoptimized={!isOptimizableImageHost(logo)}
            />
          ) : (
            <span className="font-display text-lg font-bold tracking-tight text-[#0B1220]">
              {brand.name}
            </span>
          )}
        </div>

        <p className="mt-3 line-clamp-1 text-center font-display text-[15px] font-bold tracking-tight text-[#0B1220]">
          {brand.name}
        </p>
        <p className="mt-0.5 line-clamp-1 text-center text-xs font-medium text-[#6B7280]">
          {displayTagline(brand)}
        </p>

        <span
          className={cn(
            'mt-auto inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold text-[#0B1220]',
            'translate-y-1 opacity-0 transition-all duration-300',
            'group-hover:translate-y-0 group-hover:opacity-100',
            'group-focus-visible:translate-y-0 group-focus-visible:opacity-100',
          )}
          style={{ backgroundColor: '#FFD400' }}
        >
          Explore Brand →
        </span>
      </div>
    </Link>
  );
}

function MarqueeRow({
  brands,
  direction,
  speedSeconds,
  pauseOnHover,
  className,
}: {
  brands: TrustedBrandCard[];
  direction: 'left' | 'right';
  speedSeconds: number;
  pauseOnHover: boolean;
  className?: string;
}) {
  // Exactly two copies → -50% translate loops seamlessly (GPU translate3d)
  const loop = useMemo(() => [...brands, ...brands], [brands]);
  if (!brands.length) return null;

  return (
    <div
      className={cn(
        'relative overflow-hidden',
        '[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        pauseOnHover && 'group/marquee',
        className,
      )}
    >
      <div
        className={cn(
          'flex w-max will-change-transform',
          direction === 'left' ? 'animate-trusted-marquee-left' : 'animate-trusted-marquee-right',
          pauseOnHover && 'group-hover/marquee:[animation-play-state:paused]',
        )}
        style={{ gap: 16, animationDuration: `${speedSeconds}s` }}
      >
        {loop.map((brand, i) => (
          <BrandCard key={`${brand.id}-${i}`} brand={brand} />
        ))}
      </div>
    </div>
  );
}

/** Soft railway / toy outlines at ~5% opacity */
function JunctionDecor() {
  const stroke = '#0B1220';
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.05]" aria-hidden>
      {/* Ticket */}
      <svg className="absolute left-[5%] top-[22%] h-14 w-20" viewBox="0 0 80 56" fill="none">
        <rect x="4" y="8" width="72" height="40" rx="6" stroke={stroke} strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="4" cy="28" r="6" fill="#FFFBE8" stroke={stroke} strokeWidth="2" />
        <circle cx="76" cy="28" r="6" fill="#FFFBE8" stroke={stroke} strokeWidth="2" />
        <path d="M22 20h28M22 28h20M22 36h24" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      </svg>
      {/* Star */}
      <svg className="absolute right-[8%] top-[18%] h-10 w-10" viewBox="0 0 40 40" fill={stroke}>
        <path d="M20 2l5 12h13l-10 8 4 13-12-8-12 8 4-13-10-8h13z" />
      </svg>
      {/* Teddy outline */}
      <svg className="absolute bottom-[20%] left-[10%] h-12 w-12" viewBox="0 0 48 48" fill="none" stroke={stroke} strokeWidth="2">
        <circle cx="14" cy="12" r="7" />
        <circle cx="34" cy="12" r="7" />
        <circle cx="24" cy="26" r="14" />
        <circle cx="18" cy="24" r="2" fill={stroke} />
        <circle cx="30" cy="24" r="2" fill={stroke} />
        <ellipse cx="24" cy="30" rx="3" ry="2" />
      </svg>
      {/* Puzzle */}
      <svg className="absolute bottom-[16%] right-[12%] h-11 w-11" viewBox="0 0 44 44" fill="none" stroke={stroke} strokeWidth="2">
        <path d="M6 6h12v6a4 4 0 108 0V6h12v12h-6a4 4 0 100 8h6v12H26v-6a4 4 0 10-8 0v6H6V26h6a4 4 0 100-8H6V6z" />
      </svg>
      {/* Train silhouette */}
      <svg className="absolute left-[46%] top-[10%] h-8 w-16" viewBox="0 0 64 32" fill={stroke}>
        <rect x="4" y="8" width="36" height="14" rx="2" />
        <path d="M40 10h12l6 6v6H40V10z" />
        <circle cx="14" cy="26" r="4" />
        <circle cx="30" cy="26" r="4" />
        <circle cx="48" cy="26" r="4" />
      </svg>
      {/* Small star */}
      <svg className="absolute right-[42%] bottom-[10%] h-6 w-6" viewBox="0 0 24 24" fill={stroke}>
        <path d="M12 1l3 7h7l-5.5 4.5 2 7.5L12 16l-6.5 4 2-7.5L2 8h7z" />
      </svg>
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
  const cards: TrustedBrandCard[] = brands.slice(0, 16).map((b, i) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    logoUrl: b.logoUrl ?? null,
    logoDarkUrl: null,
    logoLightUrl: null,
    brandColor: null,
    categoryBadge: null,
    isOfficialPartner: false,
    tagline: 'Premium Toy Brand',
    sortOrder: i,
  }));
  const mid = Math.ceil(cards.length / 2);
  return {
    ...DEFAULT_TRUSTED_BRANDS_CONFIG,
    cardWidth: CARD_W,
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
  const config = useMemo(() => {
    if (data?.enabled && ((data.row1?.length ?? 0) > 0 || (data.row2?.length ?? 0) > 0)) {
      return data;
    }
    if (fallbackBrands?.length) return brandsToPayload(fallbackBrands);
    return data ?? { ...DEFAULT_TRUSTED_BRANDS_CONFIG, row1: [], row2: [] };
  }, [data, fallbackBrands]);

  const row1 = useMemo(() => config.row1 ?? [], [config.row1]);
  const row2 = useMemo(() => config.dualRow ? (config.row2 ?? []) : [], [config.dualRow, config.row2]);
  const mobileRow = useMemo(() => {
    const seen = new Set<string>();
    const merged: TrustedBrandCard[] = [];
    for (const b of [...row1, ...row2]) {
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      merged.push(b);
    }
    return merged;
  }, [row1, row2]);

  if (!config.enabled) return null;
  if (!row1.length && !row2.length) return null;

  const speed1 = config.speedSeconds || 42;
  const speed2 = Math.round(speed1 * 1.35);

  return (
    <section
      className="relative overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #FFFBE8 0%, #FFF7D6 50%, #FFFBE8 100%)',
        color: '#0B1220',
        paddingTop: 100,
        paddingBottom: 100,
      }}
    >
      {/* Soft radial wash — not a solid yellow band */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(255,212,0,0.12), transparent 70%), radial-gradient(ellipse 50% 40% at 80% 100%, rgba(255,196,0,0.08), transparent 65%)',
        }}
        aria-hidden
      />

      {config.showDecorations ? <JunctionDecor /> : null}

      <div
        className="relative z-[1] mx-auto w-full max-w-[1400px]"
        style={{ paddingLeft: 'clamp(1rem, 5vw, 80px)', paddingRight: 'clamp(1rem, 5vw, 80px)' }}
      >
        <PremiumTrackDivider className="opacity-20" />

        {/* Title + View All inline */}
        <div className="flex flex-col gap-3 py-8 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div className="min-w-0 max-w-2xl">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#6B7280]">
              🚂 Trusted Brands
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl lg:text-[2.75rem]">
              {config.heading}
            </h2>
            {config.subtitle ? (
              <p className="mt-3 text-lg font-medium leading-relaxed text-[#394150]" style={{ fontSize: 18, fontWeight: 500 }}>
                {config.subtitle}
              </p>
            ) : null}
          </div>
          <Link
            href="/brands"
            className="inline-flex shrink-0 items-center gap-1 self-start rounded-full border border-[#0B1220]/12 bg-white/80 px-5 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:border-transparent hover:bg-[#FFD400] sm:self-auto"
          >
            View All →
          </Link>
        </div>
      </div>

      {/* Mobile: single horizontal marquee */}
      <div className="relative z-[1] mt-2 md:hidden">
        <MarqueeRow
          brands={mobileRow}
          direction="left"
          speedSeconds={speed1}
          pauseOnHover={config.pauseOnHover}
        />
      </div>

      {/* Desktop: dual opposite rows */}
      <div className="relative z-[1] mt-2 hidden space-y-5 md:block">
        <MarqueeRow
          brands={row1.length ? row1 : mobileRow}
          direction={config.row1Direction}
          speedSeconds={speed1}
          pauseOnHover={config.pauseOnHover}
        />
        {(row2.length > 0 || (config.dualRow && mobileRow.length > 4)) && (
          <MarqueeRow
            brands={row2.length ? row2 : mobileRow.slice().reverse()}
            direction={config.row2Direction}
            speedSeconds={speed2}
            pauseOnHover={config.pauseOnHover}
          />
        )}
      </div>

      <div
        className="relative z-[1] mx-auto mt-10 w-full max-w-[1400px]"
        style={{ paddingLeft: 'clamp(1rem, 5vw, 80px)', paddingRight: 'clamp(1rem, 5vw, 80px)' }}
      >
        <PremiumTrackDivider className="opacity-20" />
      </div>
    </section>
  );
}
