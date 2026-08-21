'use client';

import { useState } from 'react';
import { HeaderDesktop } from '@/components/layout/HeaderDesktop';
import { HeaderMobile } from '@/components/layout/HeaderMobile';
import { MobileNavHost } from '@/components/layout/mobile-nav/MobileNavHost';
import { LocationModal } from '@/components/layout/LocationModal';
import { LocationAutoPrefill } from '@/components/layout/LocationAutoPrefill';

export function Header({ discoveryNav }: { discoveryNav?: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-sticky">
        <HeaderDesktop discoveryNav={discoveryNav} />
        <HeaderMobile onOpenMenu={() => setMobileOpen(true)} discoveryNav={discoveryNav} />
      </header>

      <MobileNavHost open={mobileOpen} onClose={() => setMobileOpen(false)} />
      {/* Single shared instance — HeaderDesktop and HeaderMobile both mount at once (CSS-hidden,
          not conditionally rendered), so the modal must live here to avoid double-mounting. */}
      <LocationModal />
      <LocationAutoPrefill />
    </>
  );
}
