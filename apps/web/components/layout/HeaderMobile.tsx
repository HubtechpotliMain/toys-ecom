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

/** [☰] [Logo] [Cart] + full-width prominent search — dedicated mobile layout, not a shrunk desktop header */
export const HeaderMobile = memo(function HeaderMobile({ onOpenMenu, discoveryNav }: HeaderMobileProps) {
  return (
    <div className="border-b border-mp-border bg-mp-surface-base pt-[env(safe-area-inset-top)] lg:hidden">
      <div className="flex h-14 items-center gap-mp-6 px-mp-6">
        <HeaderMobileMenuButton onClick={onOpenMenu} />
        <div className="flex flex-1 items-center justify-center">
          <HeaderMobileLogo />
        </div>
        <HeaderWishlist />
        <HeaderShoppingBag />
      </div>
      <div className="px-mp-6 pb-mp-6">
        <HeaderSearch className="h-11" />
      </div>
      <div className="px-mp-6 pb-mp-3">
        <HeaderLocationButton className="flex items-center gap-mp-2 text-mp-sm text-mp-text-secondary" />
      </div>
      {discoveryNav}
    </div>
  );
});
