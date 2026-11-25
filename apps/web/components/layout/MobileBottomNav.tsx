'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Grid3X3, Search, Heart, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { useWishlist } from '@/hooks/use-wishlist';
import { cn } from '@/lib/utils';
import { isHomePathname } from '@/lib/is-homepage';

/**
 * Five equal destinations, 56px tall plus the safe-area inset, which
 * `BottomChromeSpacer` reserves at document level so nothing ends up
 * underneath it.
 *
 * The active state is a top rule in brand yellow plus ink-coloured text — not
 * yellow text. Khilona yellow (#FFD400) against the white bar is roughly
 * 1.5:1, nowhere near the 4.5:1 a label needs, so the colour marks the tab
 * and the text stays legible. `aria-current` carries the same fact for
 * assistive tech, so the state is never colour-only.
 */
interface TabProps {
  icon: LucideIcon;
  label: string;
  active: boolean;
  badge?: number;
}

const TAB_CLASS =
  'relative flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500';

function TabInner({ icon: Icon, label, active, badge }: TabProps) {
  return (
    <>
      {active && (
        <span
          className="absolute inset-x-3 top-0 h-[2px] rounded-b-full bg-spark-500"
          aria-hidden
        />
      )}
      <span className="relative shrink-0">
        <Icon className="h-[1.375rem] w-[1.375rem]" strokeWidth={active ? 2.25 : 1.75} />
        {badge !== undefined && badge > 0 && (
          <span className="absolute -right-2 -top-1.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-ember-600 px-[3px] text-[9px] font-bold text-white">
            {badge > 99 ? '99+' : badge}
            <span className="sr-only">items in wishlist</span>
          </span>
        )}
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const open = useSearchOverlay((s) => s.open);
  const { count: wishlistCount } = useWishlist();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const tone = (active: boolean) =>
    active ? 'font-semibold text-surface-ink' : 'font-medium text-surface-ink-muted';

  const isHome = isHomePathname(pathname);
  // startsWith, not ===, so a customer browsing any /categories/[slug] PLP
  // still sees the tab they are conceptually inside as active.
  const isCategories = pathname.startsWith('/categories');
  const isWishlist = pathname === '/wishlist';
  // Every /account/* route keeps the Account tab lit, including
  // /account/wishlist: inside the account area the customer's sense of place
  // is "I am in my account", and two tabs competing for the same page was
  // worse wayfinding than one consistent one.
  const isAccount = pathname.startsWith('/account');
  // Product pages on phones get the purchase bar instead (ProductStickyBar).
  // Nav + purchase bar + cookie notice stacked to a quarter of the screen, and
  // every big shopping app drops the tab bar on the product page for the same
  // reason: there, the one action that matters is buying. The header's back
  // arrow, search and cart stay available. From md up there is no purchase
  // bar, so the nav comes back.
  const isProductPage = pathname.startsWith('/products/');

  return (
    <nav
      className={cn(
        'fixed bottom-0 left-0 right-0 z-50 h-14 w-full items-stretch border-t border-border/60 bg-surface-snow pb-[env(safe-area-inset-bottom)] shadow-mp-header lg:hidden',
        isProductPage ? 'hidden md:flex' : 'flex',
      )}
      style={{ boxSizing: 'border-box' }}
      aria-label="Main"
    >
      <Link
        href="/"
        aria-current={isHome ? 'page' : undefined}
        className={cn(TAB_CLASS, tone(isHome))}
      >
        <TabInner icon={Home} label="Home" active={isHome} />
      </Link>

      <Link
        href="/categories"
        aria-current={isCategories ? 'page' : undefined}
        className={cn(TAB_CLASS, tone(isCategories))}
      >
        <TabInner icon={Grid3X3} label="Categories" active={isCategories} />
      </Link>

      <button type="button" onClick={() => open()} className={cn(TAB_CLASS, tone(false))}>
        <TabInner icon={Search} label="Search" active={false} />
      </button>

      <Link
        href="/wishlist"
        aria-current={isWishlist ? 'page' : undefined}
        className={cn(TAB_CLASS, tone(isWishlist))}
      >
        <TabInner
          icon={Heart}
          label="Wishlist"
          active={isWishlist}
          badge={hasMounted ? wishlistCount : 0}
        />
      </Link>

      <Link
        href="/account"
        aria-current={isAccount ? 'page' : undefined}
        className={cn(TAB_CLASS, tone(isAccount))}
      >
        <TabInner icon={User} label="Account" active={isAccount} />
      </Link>
    </nav>
  );
}
