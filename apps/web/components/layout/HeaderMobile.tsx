'use client';

import { memo } from 'react';
import { HeaderMobileMenuButton } from '@/components/layout/HeaderMobileMenuButton';
import { HeaderMobileLogo } from '@/components/layout/HeaderMobileLogo';
import { HeaderMobileSearch } from '@/components/layout/HeaderMobileSearch';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { cn } from '@/lib/utils';

interface HeaderMobileProps {
  onOpenMenu: () => void;
}

/**
 * Marketplace mobile header — compact, always-opaque.
 * Layout: [☰] [Khilona Junction] [Cart]
 * Search is prominent via MobileBottomNav and HeaderMobileSearch.
 */
export const HeaderMobile = memo(function HeaderMobile({ onOpenMenu }: HeaderMobileProps) {
  return (
    <div
      className={cn(
        'lg:hidden',
        'pt-[env(safe-area-inset-top)]',
        'border-b border-border/40 bg-surface-snow shadow-mp-header',
      )}
    >
      {/* Row 1 — Menu, Logo, Cart */}
      <div className="relative mx-auto flex h-12 max-w-[100vw] items-center px-3 sm:px-4">
        {/* Left — menu */}
        <div className="z-10 flex w-10 shrink-0 items-center justify-start">
          <HeaderMobileMenuButton onClick={onOpenMenu} />
        </div>

        {/* Center — logo (absolute, immune to badge width changes) */}
        <div className="pointer-events-none absolute inset-x-0 flex h-12 items-center justify-center px-12">
          <HeaderMobileLogo />
        </div>

        {/* Right — search, bag */}
        <div className="z-10 ml-auto flex shrink-0 items-center justify-end gap-0">
          <HeaderMobileSearch />
          <HeaderShoppingBag className="shrink-0" />
        </div>
      </div>
    </div>
  );
});
