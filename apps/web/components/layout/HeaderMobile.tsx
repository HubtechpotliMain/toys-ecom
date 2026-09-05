'use client';

import { memo } from 'react';
import { HeaderMobileMenuButton } from '@/components/layout/HeaderMobileMenuButton';
import { HeaderMobileLogo } from '@/components/layout/HeaderMobileLogo';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { HeaderLocationButton } from '@/components/layout/HeaderLocationButton';

/**
 * Homepage mobile header, split into its two scroll tiers.
 *
 *  Tier 1 (scrolls away):  [☰]  [Logo]  [♡]  [🛒]   → HeaderMobileTopBar
 *  Tier 2 (sticky):        [🔍 Search] [📍 Deliver to …] → HeaderMobileSearchBar
 *
 * The two tiers used to be a Fragment whose stickiness depended on them
 * happening to be siblings of the page scroll root. `Header` now owns one
 * explicit sticky container instead, so Tier 2 is a plain block and the
 * category navigation sticks with it as one group.
 */
export const HeaderMobileTopBar = memo(function HeaderMobileTopBar({
  onOpenMenu,
}: {
  onOpenMenu: () => void;
}) {
  return (
    <header
      className="bg-mp-surface-base pt-[env(safe-area-inset-top)] lg:hidden"
      aria-label="Site header"
    >
      <div className="flex h-14 items-center gap-mp-6 border-b border-mp-border/40 px-mp-6">
        <HeaderMobileMenuButton onClick={onOpenMenu} />
        <div className="flex flex-1 items-center justify-center">
          <HeaderMobileLogo />
        </div>
        <HeaderWishlist />
        <HeaderShoppingBag />
      </div>
    </header>
  );
});

export const HeaderMobileSearchBar = memo(function HeaderMobileSearchBar() {
  return (
    <div className="border-b border-mp-border bg-mp-surface-base px-mp-6 pb-2 pt-1.5 lg:hidden">
      <HeaderSearch className="h-11" />
      <HeaderLocationButton className="-mb-1 mt-0.5 flex min-h-11 items-center gap-mp-2 text-mp-sm text-mp-text-secondary" />
    </div>
  );
});
