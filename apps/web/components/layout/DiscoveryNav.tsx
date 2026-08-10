'use client';

import Link from 'next/link';
import { AllCategoriesMegaMenu } from '@/components/layout/mega-menu/AllCategoriesMegaMenu';
import { AgeDropdown } from '@/components/layout/discovery/AgeDropdown';
import { PriceDropdown } from '@/components/layout/discovery/PriceDropdown';
import { BrandDropdown } from '@/components/layout/discovery/BrandDropdown';

/**
 * Yellow discovery navigation bar — desktop only.
 * Replaces the old min-w-max category scroller with a clean 7-item row
 * that never exceeds the viewport width.
 */
export function DiscoveryNav() {
  return (
    <nav
      aria-label="Shop discovery"
      className="hidden lg:block border-t border-[#e6c800]/40 bg-[#FFF8CC]"
    >
      <div className="mx-auto flex h-11 max-w-[1800px] items-center px-3 lg:px-6">
        {/* Primary discovery — mega menu */}
        <AllCategoriesMegaMenu />

        {/* Divider */}
        <span className="mx-1 h-4 w-px bg-[#111827]/15" aria-hidden />

        {/* Filter dropdowns */}
        <AgeDropdown />
        <PriceDropdown />
        <BrandDropdown />

        {/* Divider */}
        <span className="mx-2 h-4 w-px bg-[#111827]/15" aria-hidden />

        {/* Quick links */}
        <Link
          href="/collections/new-arrivals"
          className="inline-flex h-11 shrink-0 items-center whitespace-nowrap px-4 text-[13px] font-semibold text-[#374151] transition-colors hover:bg-white/70 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]/30"
        >
          New Arrivals
        </Link>
        <Link
          href="/collections/best-sellers"
          className="inline-flex h-11 shrink-0 items-center whitespace-nowrap px-4 text-[13px] font-semibold text-[#374151] transition-colors hover:bg-white/70 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]/30"
        >
          Best Sellers
        </Link>
        <Link
          href="/collections/offers"
          className="inline-flex h-11 shrink-0 items-center whitespace-nowrap px-4 text-[13px] font-extrabold text-orange-600 transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          Offers&nbsp;🔥
        </Link>
      </div>
    </nav>
  );
}
