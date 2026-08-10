'use client';

import { MapPin } from 'lucide-react';
import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { CATEGORY_NAV } from '@/lib/navigation';
import { CategoryMegaMenu } from '@/components/layout/mega-menu/CategoryMegaMenu';
import { AllCategoriesMegaMenu } from '@/components/layout/mega-menu/AllCategoriesMegaMenu';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { PromoStrip } from '@/components/layout/PromoStrip';

/**
 * Dense 3-row marketplace header (desktop):
 * 1. logo + prominent search + location/account/wishlist/cart
 * 2. horizontal category nav with mega-menu, overflow-scrollable
 * 3. compact promo strip
 */
export function HeaderDesktop() {
  return (
    <div className="hidden border-b border-mp-border bg-mp-surface-base lg:block">
      <div className="container mx-auto flex h-16 items-center gap-mp-10 px-mp-9">
        <BrandLogoLink size="desktop" priority className="shrink-0" />

        <HeaderSearch className="max-w-[560px] flex-1" />

        <div className="flex shrink-0 items-center gap-mp-9">
          <button
            type="button"
            className="flex items-center gap-mp-2 text-mp-sm text-mp-text-secondary transition-colors duration-mp-instant hover:text-mp-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
          >
            <MapPin className="h-4 w-4" aria-hidden />
            <span>Deliver to</span>
          </button>
          <ProfileMenu variant="header" />
          <HeaderWishlist />
          <HeaderShoppingBag />
        </div>
      </div>

      <nav
        aria-label="Categories"
        className="overflow-x-auto border-t border-mp-border bg-white"
      >
        <div className="container mx-auto flex h-10 min-w-max items-stretch px-mp-9">
          {/* ALL CATEGORIES â€” FirstCry-style full mega dropdown */}
          <AllCategoriesMegaMenu />

          {/* Individual category pills with per-category mega menu */}
          {CATEGORY_NAV.map((item) => (
            <CategoryMegaMenu key={item.href} item={item} />
          ))}
        </div>
      </nav>

      <PromoStrip />
    </div>
  );
}
