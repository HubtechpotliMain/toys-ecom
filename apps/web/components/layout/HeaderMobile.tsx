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
 * IMPORTANT: Returns a React Fragment so Tier 1 and Tier 2 are SIBLINGS in
 * the document — not children of a common bounded parent.  `position:sticky`
 * on Tier 2 is then bounded only by the page scroll root (SiteChrome's
 * min-h-screen flex wrapper), so the search bar stays pinned for the entire
 * page scroll — exactly like Flipkart / Amazon mobile.
 *
 * If both tiers were inside one wrapping div, the sticky would stop working
 * as soon as the parent div's bottom edge left the viewport (~118px of scroll).
 */
export const HeaderMobile = memo(function HeaderMobile({
  onOpenMenu,
  discoveryNav,
}: HeaderMobileProps) {
  return (
    <>
      {/* ── Tier 1: Logo row — normal flow, scrolls off screen ── */}
      <header className="bg-mp-surface-base pt-[env(safe-area-inset-top)] lg:hidden" aria-label="Site header">
        <div className="flex h-14 items-center gap-mp-6 border-b border-mp-border/40 px-mp-6">
          <HeaderMobileMenuButton onClick={onOpenMenu} />
          <div className="flex flex-1 items-center justify-center">
            <HeaderMobileLogo />
          </div>
          <HeaderWishlist />
          <HeaderShoppingBag />
        </div>
      </header>

      {/* ── Tier 2: Search + location — sibling to Tier 1, sticks to viewport top ── */}
      <div className="sticky top-0 z-[90] border-b border-mp-border bg-mp-surface-base px-mp-6 pb-2 pt-1.5 lg:hidden">
        <HeaderSearch className="h-11" />
        <HeaderLocationButton className="mt-1.5 flex items-center gap-mp-2 text-mp-sm text-mp-text-secondary" />
      </div>

      {/* ── Discovery nav — yellow strip, homepage only, not sticky ── */}
      {discoveryNav}
    </>
  );
});
