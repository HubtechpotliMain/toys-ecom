'use client';

import { useState } from 'react';
import { HeaderDesktop } from '@/components/layout/HeaderDesktop';
import { HeaderMobile } from '@/components/layout/HeaderMobile';
import { MobileNavHost } from '@/components/layout/mobile-nav/MobileNavHost';

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-sticky bg-surface-cloud/0">
        <HeaderDesktop />
        <HeaderMobile onOpenMenu={() => setMobileOpen(true)} />
      </header>

      <MobileNavHost open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
