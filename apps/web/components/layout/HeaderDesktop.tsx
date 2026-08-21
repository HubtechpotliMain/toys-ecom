'use client';

import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { PromoStrip } from '@/components/layout/PromoStrip';
import { DiscoveryNav } from '@/components/layout/DiscoveryNav';
import { HeaderLocationButton } from '@/components/layout/HeaderLocationButton';

/**
 * Marketplace header (desktop):
 * 1. logo + prominent search + location/account/wishlist/cart
 * 2. yellow discovery nav (All Categories, By Age, By Price, Brands, quick links)
 * 3. compact promo strip
 */
export function HeaderDesktop({ discoveryNav }: { discoveryNav?: React.ReactNode }) {
  return (
    <div className="hidden border-b border-mp-border bg-mp-surface-base lg:block">
      <div className="container mx-auto flex h-16 items-center gap-mp-10 px-mp-9">
        <BrandLogoLink size="desktop" priority className="shrink-0" />

        <HeaderSearch className="max-w-[560px] flex-1" />

        <div className="flex shrink-0 items-center gap-mp-9">
          <HeaderLocationButton />
          <ProfileMenu variant="header" />
          <HeaderWishlist />
          <HeaderShoppingBag />
        </div>
      </div>

      {discoveryNav || <DiscoveryNav />}

      <PromoStrip />
    </div>
  );
}
