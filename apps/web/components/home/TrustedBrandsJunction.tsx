'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { TrustedBrandCard, TrustedBrandsPayload } from '@repo/types';
import { DEFAULT_TRUSTED_BRANDS_CONFIG } from '@repo/types';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

/**
 * Compact "Top Brands" logo strip.
 *
 * Previously this section (220×190px cards, brand name + tagline text,
 * hover "Explore Brand" pill, dual auto-scrolling marquee rows, ~100px
 * top/bottom padding, yellow gradient background) took up a full viewport's
 * height and read as a second hero rather than a brand-trust strip — the
 * exact "too large and visually inefficient" complaint this rewrite
 * addresses. Now: one row, logos only, no cards, no auto-scroll (a
 * user-controlled swipe/scroll strip, matching the snap-scroll pattern
 * already used by CategoryHero's subcategory rail), compact height, neutral
 * background.
 *
 * Keeps the exact same admin-controlled data contract (`TrustedBrandsPayload`
 * / `fallbackBrands`) so the admin panel's brand logo/link/order/active
 * fields keep working unchanged — only the rendering changed.
 */

function brandsToPayload(
  brands: Array<{
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    description?: string | null;
  }>,
): TrustedBrandsPayload {
  const cards: TrustedBrandCard[] = brands.map((b, i) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    logoUrl: b.logoUrl ?? null,
    logoDarkUrl: null,
    logoLightUrl: null,
    brandColor: null,
    categoryBadge: null,
    isOfficialPartner: false,
    tagline: null,
    sortOrder: i,
  }));
  return { ...DEFAULT_TRUSTED_BRANDS_CONFIG, row1: cards, row2: [] };
}

function BrandLogo({ brand }: { brand: TrustedBrandCard }) {
  const logo = brand.logoDarkUrl || brand.logoUrl || brand.logoLightUrl;

  return (
    <Link
      href={`/brands/${brand.slug}`}
      aria-label={`Explore ${brand.name}`}
      className={cn(
        'flex h-16 w-28 shrink-0 snap-start items-center justify-center rounded-lg border border-black/[0.05] bg-white px-3',
        'transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:shadow-soft',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
      )}
    >
      {logo ? (
        <Image
          src={logo}
          alt={brand.name}
          width={96}
          height={40}
          className="h-full max-h-9 w-auto object-contain grayscale-[15%] transition-[filter] duration-200 hover:grayscale-0"
          unoptimized={!isOptimizableImageHost(logo)}
        />
      ) : (
        <span className="truncate text-xs font-semibold text-surface-ink-muted">{brand.name}</span>
      )}
    </Link>
  );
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

  // Single row only, per the redesign spec — merge both admin rows (in case
  // an existing config still has brands split across row1/row2) and dedupe,
  // preserving each brand's admin-set sortOrder.
  const brands = useMemo(() => {
    const seen = new Set<string>();
    const merged: TrustedBrandCard[] = [];
    for (const b of [...(config.row1 ?? []), ...(config.row2 ?? [])]) {
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      merged.push(b);
    }
    return merged.sort((a, b) => a.sortOrder - b.sortOrder);
  }, [config.row1, config.row2]);

  if (!config.enabled || !brands.length) return null;

  return (
    <section className="border-y border-black/[0.05] bg-white py-4 md:py-5" aria-label="Trusted brands">
      <div className="mp-container">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-surface-ink-muted md:text-base">
            {config.heading || 'Top Brands'}
          </h2>
          {config.showCta ? (
            <Link
              href="/brands"
              className="shrink-0 text-xs font-semibold text-surface-ink-muted transition-colors hover:text-joy-600 md:text-sm"
            >
              View All →
            </Link>
          ) : null}
        </div>

        {/* Single-row, user-controlled horizontal scroll — snap-scroll on
            touch, native scrollbar hidden (see .mp-scroll-hidden), no
            auto-playing marquee so it never moves outside the viewer's
            control. */}
        <div className="mp-scroll-hidden flex snap-x snap-proximity gap-3 overflow-x-auto scroll-smooth pb-1">
          {brands.map((brand) => (
            <BrandLogo key={brand.id} brand={brand} />
          ))}
        </div>
      </div>
    </section>
  );
}
