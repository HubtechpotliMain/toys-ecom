'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { HeaderDesktop } from '@/components/layout/HeaderDesktop';
import { HeaderMobile } from '@/components/layout/HeaderMobile';
import { MobileInnerHeader } from '@/components/layout/MobileInnerHeader';
import { MobileNavHost } from '@/components/layout/mobile-nav/MobileNavHost';
import { LocationModal } from '@/components/layout/LocationModal';
import { LocationAutoPrefill } from '@/components/layout/LocationAutoPrefill';

/**
 * Top-level site header — distinct layouts for desktop vs mobile, and for
 * the homepage vs inner pages:
 *
 * Desktop (≥lg): full sticky header with logo, search, discovery nav, promo.
 *
 * Mobile homepage: logo row scrolls away with the page; search bar + location
 * becomes sticky once the logo is off-screen (Flipkart / Amazon scroll pattern).
 *
 * Mobile inner pages (product, account, categories, cart, …): minimal sticky
 * bar with back arrow | search | cart badge only — no logo, no hamburger.
 * Bottom nav handles primary navigation.
 *
 * usePathname() is the authoritative source for isHomepage because it
 * updates on every client-side navigation, unlike server-side x-pathname
 * which can be stale when a shared layout is preserved across navigations.
 */
export function Header({ discoveryNav }: { discoveryNav?: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const isHomepage = pathname === '/';

  return (
    <>
      {/* ── Desktop: always-sticky full marketplace header ── */}
      <header className="sticky top-0 z-sticky hidden lg:block">
        <HeaderDesktop discoveryNav={isHomepage ? discoveryNav : null} />
      </header>

      {/* ── Mobile homepage: full header — logo scrolls, search sticks ──
           HeaderMobile returns a Fragment so its two children are siblings here,
           not inside a common bounded parent. The sticky search tier therefore
           sticks to the viewport root (SiteChrome's min-h-screen container)
           rather than being bounded by a small header wrapper. */}
      {isHomepage && (
        <>
          <HeaderMobile
            onOpenMenu={() => setMobileOpen(true)}
            discoveryNav={discoveryNav}
          />
          <MobileNavHost open={mobileOpen} onClose={() => setMobileOpen(false)} />
        </>
      )}

      {/* ── Mobile inner pages: minimal back + search + cart, sticky ── */}
      {!isHomepage && <MobileInnerHeader />}

      {/* Shared modals — always present regardless of page */}
      <LocationModal />
      <LocationAutoPrefill />
    </>
  );
}
