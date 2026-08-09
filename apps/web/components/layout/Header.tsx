'use client';

import { useState } from 'react';
import { HeaderDesktop } from '@/components/layout/HeaderDesktop';
import { HeaderMobile } from '@/components/layout/HeaderMobile';
import { HeaderCategoryNav } from '@/components/layout/HeaderCategoryNav';
import { HeaderPromoStrip } from '@/components/layout/HeaderPromoStrip';
import { MobileNavHost } from '@/components/layout/mobile-nav/MobileNavHost';

/**
 * Marketplace header — 3-row dense layout.
 * Row 1: Logo + Search + Account actions (HeaderDesktop / HeaderMobile)
 * Row 2: Category navigation (HeaderCategoryNav) — desktop only
 * Row 3: Promotional strip (HeaderPromoStrip) — all breakpoints
 */
export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-sticky bg-surface-snow">
        <HeaderDesktop />
        <HeaderMobile onOpenMenu={() => setMobileOpen(true)} />
        <HeaderCategoryNav />
        <HeaderPromoStrip />
      </header>

      <MobileNavHost open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
