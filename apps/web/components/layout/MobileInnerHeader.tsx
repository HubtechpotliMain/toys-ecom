'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { HeaderSearch } from '@/components/layout/HeaderSearch';
import { HeaderShoppingBag } from '@/components/commerce/HeaderShoppingBag';

/**
 * Minimal sticky header for non-homepage mobile pages (PDP, account,
 * category, cart, etc.).
 *
 * Matches Flipkart / Meesho inner-page pattern:
 *   ← back  |  🔍 search bar (expands)  |  🛒 cart badge
 *
 * No logo, no hamburger — bottom nav handles primary navigation on mobile.
 * The back button uses router.back() which mirrors the browser Back gesture.
 *
 * Stickiness belongs to the single chrome group in Header.tsx. This element
 * used to carry its own `sticky top-0 z-sticky`, which inside that group
 * would be a nested sticky with a duplicate z-index to keep in sync.
 */
export function MobileInnerHeader() {
  const router = useRouter();
  const pathname = usePathname();
  // The header lives in the shared layout, so it survives client navigations:
  // the path it first mounted on tells us whether the shopper has moved
  // inside the shop since landing.
  const [landingPath] = useState(pathname);

  // A parent who opens a product from a WhatsApp link or a Google result has
  // no in-shop history: router.back() took them straight out of the shop. In
  // that case Back goes to the home page instead.
  const goBack = () => {
    const movedInApp = pathname !== landingPath;
    let cameFromShop = false;
    try {
      cameFromShop = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin;
    } catch {
      cameFromShop = false;
    }
    if (movedInApp || cameFromShop) router.back();
    else router.push('/');
  };

  return (
    <header
      className="border-b border-mp-border bg-white pt-[env(safe-area-inset-top)] lg:hidden"
      aria-label="Page header"
    >
      <div className="flex h-14 items-center gap-2 px-3">
        <button
          type="button"
          onClick={goBack}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-surface-ink transition-colors hover:bg-surface-mist active:bg-surface-mist/80"
          aria-label="Go back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <HeaderSearch className="h-10" />
        </div>
        <div className="shrink-0">
          <HeaderShoppingBag />
        </div>
      </div>
    </header>
  );
}
