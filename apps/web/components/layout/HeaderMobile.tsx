'use client';

import { memo } from 'react';
import { usePathname } from 'next/navigation';
import { HeaderMobileMenuButton } from '@/components/layout/HeaderMobileMenuButton';
import { HeaderMobileLogo } from '@/components/layout/HeaderMobileLogo';
import { HeaderMobileSearch } from '@/components/layout/HeaderMobileSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { useHeaderScroll } from '@/components/layout/useHeaderScroll';
import { cn } from '@/lib/utils';

interface HeaderMobileProps {
  onOpenMenu: () => void;
}

export const HeaderMobile = memo(function HeaderMobile({ onOpenMenu }: HeaderMobileProps) {
  const pathname = usePathname();
  const scrolled = useHeaderScroll();
  const isHome = pathname === '/';
  const isTransparent = isHome && !scrolled;

  return (
    <div
      className={cn(
        'lg:hidden',
        'pt-[env(safe-area-inset-top)]',
        'transition-[background-color,box-shadow,border-color,backdrop-filter] duration-delight ease-delight',
        isTransparent
          ? 'border-b border-transparent bg-transparent shadow-none backdrop-blur-none'
          : 'border-b border-border/40 bg-surface-cloud/80 shadow-soft backdrop-blur-md supports-[backdrop-filter]:bg-surface-cloud/72',
      )}
    >
      <div className="relative mx-auto flex h-16 max-w-[100vw] items-center px-3 sm:px-4">
        {/* Left — menu */}
        <div className="z-10 flex w-[4.75rem] shrink-0 items-center justify-start sm:w-20">
          <HeaderMobileMenuButton onClick={onOpenMenu} />
        </div>

        {/* Center — logo (absolute, immune to badge width changes) */}
        <div className="pointer-events-none absolute inset-x-0 flex h-16 items-center justify-center px-[4.75rem] sm:px-20">
          <HeaderMobileLogo />
        </div>

        {/* Right — search, wishlist, bag */}
        <div className="z-10 ml-auto flex shrink-0 items-center justify-end gap-0">
          <HeaderMobileSearch />
          <HeaderWishlist className="shrink-0" />
          <HeaderShoppingBag className="shrink-0" />
        </div>
      </div>
    </div>
  );
});
