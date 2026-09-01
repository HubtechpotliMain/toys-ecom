'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { HeaderDesktop } from '@/components/layout/HeaderDesktop';
import { HeaderMobileTopBar, HeaderMobileSearchBar } from '@/components/layout/HeaderMobile';
import { MobileInnerHeader } from '@/components/layout/MobileInnerHeader';
import { CategoryNavigation } from '@/components/layout/CategoryNavigation';
import { PromoStrip } from '@/components/layout/PromoStrip';
import { MobileNavHost } from '@/components/layout/mobile-nav/MobileNavHost';
import { LocationModal } from '@/components/layout/LocationModal';
import { LocationAutoPrefill } from '@/components/layout/LocationAutoPrefill';
import type { CategoryNode } from '@/lib/api-types';

/**
 * Top-level site header.
 *
 * Document order is the one the design calls for:
 *
 *   Announcement bar   (SiteChrome)
 *   Main header        ← sticky group ┐
 *   Category nav       ← sticky group ┘
 *   Trust / promo strip  (scrolls away)
 *   Page content
 *
 * There is exactly ONE sticky container. Previously the desktop header and
 * the mobile search tier were two independent `position: sticky` siblings
 * and the category bar was a prop threaded into both header variants, which
 * painted it twice on desktop. Collapsing them into a single sticky group
 * means no duplicate DOM, no competing sticky offsets, one z-index, and no
 * per-breakpoint `top` arithmetic to keep in sync.
 *
 * usePathname() is the authoritative source for isHomepage because it
 * updates on every client-side navigation, unlike server-side x-pathname
 * which can be stale when a shared layout is preserved across navigations.
 */
export function Header({ categories = [] }: { categories?: CategoryNode[] }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const isHomepage = pathname === '/';

  return (
    <>
      {/* Mobile homepage tier 1 — logo row, deliberately outside the sticky
          group so it scrolls away (Flipkart / Amazon mobile pattern). */}
      {isHomepage && <HeaderMobileTopBar onOpenMenu={() => setMobileOpen(true)} />}

      <div className="sticky top-0 z-sticky">
        <HeaderDesktop />
        {isHomepage ? <HeaderMobileSearchBar /> : <MobileInnerHeader />}
        {isHomepage && <CategoryNavigation categories={categories} />}
      </div>

      {/* Trust strip — below the sticky group, so it scrolls away and does
          not eat vertical space for the whole session. Desktop-only (the
          component is hidden lg:block) and shown on every page, as before. */}
      <PromoStrip />

      {isHomepage && <MobileNavHost open={mobileOpen} onClose={() => setMobileOpen(false)} />}

      {/* Shared modals — always present regardless of page */}
      <LocationModal />
      <LocationAutoPrefill />
    </>
  );
}
