'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { DESKTOP_HEADER_NAV, SITE_NAME } from '@/lib/navigation';
import { HeaderNavLink } from '@/components/layout/HeaderNavLink';
import { DesktopMegaMenu } from '@/components/layout/mega-menu/DesktopMegaMenu';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { useHeaderScroll } from '@/components/layout/useHeaderScroll';
import { cn } from '@/lib/utils';

import { HEADER_LOGO_ANIMATION_KEY } from '@/lib/header-constants';
import { headerEaseDelight, headerMotion } from '@/lib/header-motion';

export function HeaderDesktop() {
  const pathname = usePathname();
  const scrolled = useHeaderScroll();
  const reducedMotion = useReducedMotion();
  const isHome = pathname === '/';
  const isTransparent = isHome && !scrolled;
  const [mounted, setMounted] = useState(false);
  const [playLogoFade, setPlayLogoFade] = useState(false);

  useEffect(() => {
    const seen = sessionStorage.getItem(HEADER_LOGO_ANIMATION_KEY);
    setPlayLogoFade(!seen);
    if (!seen) {
      sessionStorage.setItem(HEADER_LOGO_ANIMATION_KEY, '1');
    }
    setMounted(true);
  }, []);

  const shouldAnimateLogo = mounted && playLogoFade && !reducedMotion;

  return (
    <div
      className={cn(
        'hidden h-16 lg:block',
        'transition-[background-color,box-shadow,border-color,backdrop-filter] duration-delight ease-delight',
        isTransparent
          ? 'border-b border-transparent bg-transparent shadow-none backdrop-blur-none'
          : 'border-b border-border/40 bg-surface-cloud/80 shadow-soft backdrop-blur-md supports-[backdrop-filter]:bg-surface-cloud/72',
      )}
    >
      <div className="container mx-auto flex h-16 items-center gap-comfort px-comfort">
        <Link
          href="/"
          className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2"
          aria-label={SITE_NAME}
        >
          {mounted ? (
            <motion.div
              initial={shouldAnimateLogo ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ duration: reducedMotion ? 0 : headerMotion.gentle, ease: headerEaseDelight }}
              className={cn(
                'origin-left transition-transform duration-delight ease-delight',
                scrolled ? 'scale-[0.92]' : 'scale-100',
              )}
            >
              <BrandLogo className={cn('h-auto w-auto transition-all duration-delight', scrolled ? 'max-h-9' : 'max-h-10')} />
            </motion.div>
          ) : (
            <BrandLogo className="max-h-10" />
          )}
        </Link>

        <nav className="flex shrink-0 items-center gap-4 xl:gap-6" aria-label="Primary">
          <DesktopMegaMenu />
          {DESKTOP_HEADER_NAV.filter((link) => link.label !== 'Shop').map((link) => (
            <HeaderNavLink key={link.href} href={link.href} label={link.label} />
          ))}
        </nav>

        <HeaderSearch className="mx-4 min-w-0 max-w-[360px] shrink-0 xl:mx-comfort xl:max-w-[450px]" />

        <div className="flex flex-1 items-center justify-end gap-1">
          <HeaderWishlist />
          <HeaderShoppingBag />
          <ProfileMenu variant="header" />
        </div>
      </div>
    </div>
  );
}
