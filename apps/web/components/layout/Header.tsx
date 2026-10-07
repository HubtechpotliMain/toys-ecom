'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { CheckoutHeader } from '@/components/layout/CheckoutHeader';
import { HeaderDesktop } from '@/components/layout/HeaderDesktop';
import { HeaderMobileTopBar, HeaderMobileSearchBar } from '@/components/layout/HeaderMobile';
import { MobileInnerHeader } from '@/components/layout/MobileInnerHeader';
import { PromoStrip } from '@/components/layout/PromoStrip';
import { LocationAutoPrefill } from '@/components/layout/LocationAutoPrefill';
import { CategoryNavigation } from '@/components/layout/CategoryNavigation';
import { isHomePathname } from '@/lib/is-homepage';

/**
 * The mega-menu tree and the mobile nav render on the homepage only, but they
 * were imported statically — so roughly 865 lines across AllCategoriesMegaMenu,
 * CategoryMegaMenu, DesktopMegaMenu, StationDirectoryPanel,
 * FeaturedJourneyPanel and PlatformCard, plus the framer-motion they pull in,
 * shipped in the shared layout chunk of every route. A PDP, a category page,
 * the cart and checkout all downloaded and parsed a menu that can never appear
 * on them.
 *
 * ssr: false because none of this is in the initial paint — the mega menu opens
 * on hover or tap, and the mobile nav on a button press.
 */
const MobileNavHost = dynamic(
  () => import('@/components/layout/mobile-nav/MobileNavHost').then((m) => m.MobileNavHost),
  { ssr: false },
);
const LocationModal = dynamic(
  () => import('@/components/layout/LocationModal').then((m) => m.LocationModal),
  { ssr: false },
);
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
  const isHomepage = isHomePathname(pathname);
  /**
   * Checkout gets a reduced header: back, brand, "secure", and nothing that
   * leads out of the funnel. See CheckoutHeader. The cart page is deliberately
   * NOT included — a shopper there is still shopping, and search and the cart
   * icon are exactly what they want.
   */
  const isCheckout = pathname?.startsWith('/checkout') ?? false;

  if (isCheckout) {
    return (
      <>
        <div className="sticky top-0 z-sticky">
          <CheckoutHeader />
        </div>
        {/* Still mounted: a shopper can have a location set mid-checkout and
            the modal is shared chrome, not header furniture. */}
        <LocationModal />
        <LocationAutoPrefill />
      </>
    );
  }

  return (
    <>
      {/* Mobile homepage tier 1 — logo row, deliberately outside the sticky
          group so it scrolls away (Flipkart / Amazon mobile pattern). */}
      {isHomepage && <HeaderMobileTopBar onOpenMenu={() => setMobileOpen(true)} />}

      <div className="sticky top-0 z-sticky">
        <HeaderDesktop />
        {isHomepage ? <HeaderMobileSearchBar /> : <MobileInnerHeader />}
        {(isHomepage || pathname.startsWith('/categories')) && (
          <CategoryNavigation
            categories={categories}
            showOnMobile={isHomepage}
          />
        )}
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
