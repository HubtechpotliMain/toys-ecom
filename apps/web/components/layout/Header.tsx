'use client';

import { useState } from 'react';
import { HeaderDesktop } from '@/components/layout/HeaderDesktop';
import { HeaderMobile } from '@/components/layout/HeaderMobile';
import { MobileNavHost } from '@/components/layout/mobile-nav/MobileNavHost';

export function Header({ discoveryNav }: { discoveryNav?: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-sticky">
        <HeaderDesktop discoveryNav={discoveryNav} />
        <HeaderMobile onOpenMenu={() => setMobileOpen(true)} discoveryNav={discoveryNav} />
      </header>

      <MobileNavHost open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
