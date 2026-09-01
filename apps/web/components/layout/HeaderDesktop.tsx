'use client';

import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { HeaderSearchInline } from '@/components/layout/HeaderSearchInline';
import { HeaderWishlist } from '@/components/commerce/HeaderWishlist';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { HeaderLocationButton } from '@/components/layout/HeaderLocationButton';
import { HeaderTrackOrder } from '@/components/layout/HeaderTrackOrder';
import { HeaderSupport } from '@/components/layout/HeaderSupport';

/**
 * Marketplace header row (desktop): logo (left) · prominent search (center) ·
 * delivery/track/support/account/wishlist/cart (right).
 *
 * The category navigation and the promo strip are siblings rendered by
 * `Header`, not children of this row — this component used to accept the nav
 * as a `discoveryNav` node, and the same node was also handed to
 * `HeaderMobile`, which painted it a second time on desktop. See
 * CategoryNavigation.tsx.
 *
 * h-20 (up from h-16): the row previously had the logo/search/actions
 * crammed into 64px with a lot of unused side padding — a taller row gives
 * the location/track/support stack room to show a two-line label (like
 * HeaderLocationButton's "Deliver to / 411001 · Pune") without the row
 * feeling cramped, and reads closer to a real marketplace header than a thin
 * utility bar.
 */
export function HeaderDesktop() {
  return (
    <div className="hidden border-b border-mp-border bg-mp-surface-base lg:block">
      <div className="container mx-auto flex h-20 items-center gap-mp-11 px-mp-9">
        <BrandLogoLink size="desktop" priority className="shrink-0" />

        {/* A real input with its suggestions anchored beneath it — desktop
            has the room, so search never leaves the page you are on. */}
        <HeaderSearchInline className="max-w-[680px] flex-1" />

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
    </div>
  );
}
