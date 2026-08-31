'use client';

import { memo } from 'react';
import { HeaderMobileMenuButton } from '@/components/layout/HeaderMobileMenuButton';
import { HeaderMobileLogo } from '@/components/layout/HeaderMobileLogo';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { HeaderLocationButton } from '@/components/layout/HeaderLocationButton';

interface HeaderMobileProps {
  onOpenMenu: () => void;
  discoveryNav?: React.ReactNode;
}

/**
 * Homepage mobile header — two-tier scroll pattern:
 *
 *  Tier 1 (scrolls away):  [☰]  [Logo]  [♡]  [🛒]
 *  Tier 2 (sticky top-0):  [🔍 Search bar]
 *                           [📍 Deliver to …]
 *  Tier 3 (scrolls):       yellow discovery nav (homepage only)
 *
 * Once the logo row scrolls off-screen, the search tier hits the viewport
 * top and sticks — exactly like Flipkart / Amazon mobile.  `position:sticky`
 * on the search tier works because html/body use `overflow-x: clip` (not
 * `overflow: hidden`), which does NOT establish a scroll container, so the
 * sticky element correctly targets the viewport scroll root.
 */
export const HeaderMobile = memo(function HeaderMobile({
  onOpenMenu,
  discoveryNav,
}: HeaderMobileProps) {
  return (
    <div className="bg-mp-surface-base pt-[env(safe-area-inset-top)]">
      {/* ── Logo row — normal flow, scrolls off screen ── */}
      <div className="flex h-14 items-center gap-mp-6 border-b border-mp-border/40 px-mp-6">
        <HeaderMobileMenuButton onClick={onOpenMenu} />
        <div className="flex flex-1 items-center justify-center">
          <HeaderMobileLogo />
        </div>
        <HeaderWishlist />
        <HeaderShoppingBag />
      </div>

      {/* ── Search + location — sticks to top once logo scrolls off ── */}
      <div className="sticky top-0 z-[90] border-b border-mp-border bg-mp-surface-base px-mp-6 pb-2 pt-1.5">
        <HeaderSearch className="h-11" />
        <HeaderLocationButton className="mt-1.5 flex items-center gap-mp-2 text-mp-sm text-mp-text-secondary" />
      </div>

      {/* ── Discovery nav — yellow strip, homepage only, not sticky ── */}
      {discoveryNav}
    </div>
  );
});
