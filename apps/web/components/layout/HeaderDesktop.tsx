'use client';

import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { PromoStrip } from '@/components/layout/PromoStrip';
import { DiscoveryNav } from '@/components/layout/DiscoveryNav';
import { HeaderLocationButton } from '@/components/layout/HeaderLocationButton';
import { HeaderTrackOrder } from '@/components/layout/HeaderTrackOrder';
import { HeaderSupport } from '@/components/layout/HeaderSupport';

/**
 * Marketplace header (desktop):
 * 1. logo (left) · prominent search (center) · delivery/track/support/account/
 *    wishlist/cart (right)
 * 2. yellow discovery nav (All Categories, By Age, By Price, Brands, quick links)
 * 3. compact promo strip
 *
 * h-20 (up from h-16): the row previously had the logo/search/actions
 * crammed into 64px with a lot of unused side padding — a taller row gives
 * the location/track/support stack room to show a two-line label (like
 * HeaderLocationButton's "Deliver to / 411001 · Pune") without the row
 * feeling cramped, and reads closer to a real marketplace header than a thin
 * utility bar.
 */
export function HeaderDesktop({ discoveryNav }: { discoveryNav?: React.ReactNode }) {
  return (
    <div className="hidden border-b border-mp-border bg-mp-surface-base lg:block">
      <div className="container mx-auto flex h-20 items-center gap-mp-11 px-mp-9">
        <BrandLogoLink size="desktop" priority className="shrink-0" />

        <HeaderSearch className="max-w-[680px] flex-1" />

        <div className="flex shrink-0 items-center gap-mp-10">
          <HeaderLocationButton />
          <div className="h-8 w-px shrink-0 bg-mp-border" aria-hidden />
          <HeaderTrackOrder />
          <HeaderSupport />
          <div className="h-8 w-px shrink-0 bg-mp-border" aria-hidden />
          <div className="flex items-center gap-mp-6">
            <ProfileMenu variant="header" />
            <HeaderWishlist />
            <HeaderShoppingBag showLabel />
          </div>
        </div>
      </div>

      {/* `undefined` (prop omitted) falls back to the default nav; an explicit
          `null` (SiteChrome hiding it on non-homepage pages) must stay hidden —
          `discoveryNav || <DiscoveryNav />` would have treated both the same. */}
      {discoveryNav === undefined ? <DiscoveryNav /> : discoveryNav}

      <PromoStrip />
    </div>
  );
}
