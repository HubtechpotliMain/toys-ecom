'use client';

import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { cn } from '@/lib/utils';

/**
 * Marketplace desktop header — Row 1
 * Dense, always-opaque, search-dominant layout.
 * Row 2 (CategoryNav) and Row 3 (PromoStrip) render separately.
 */
export function HeaderDesktop() {
  return (
    <div
      className={cn(
        'hidden lg:block',
        'h-[var(--kj-mp-header-h1)]',
        'border-b border-border/40 bg-surface-snow shadow-mp-header',
      )}
    >
      <div className="mp-container flex h-full items-center gap-4">
        {/* Left — Logo */}
        <div className="shrink-0">
          <BrandLogoLink size="desktop" priority />
        </div>

        {/* Center — Search (dominant, flexible width) */}
        <HeaderSearch className="mx-4 min-w-0 flex-1 xl:mx-6" />

        {/* Right — Account actions */}
        <div className="flex shrink-0 items-center gap-1">
          <ProfileMenu variant="header" />
          <HeaderWishlist />
          <HeaderShoppingBag />
        </div>
      </div>
    </div>
  );
}
