'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Grid3X3, Search, Heart, User } from 'lucide-react';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { useWishlist } from '@/hooks/use-wishlist';
import { cn } from '@/lib/utils';
import { isHomePathname } from '@/lib/is-homepage';

export function MobileBottomNav() {
  const pathname = usePathname();
  const open = useSearchOverlay((s) => s.open);
  const { count: wishlistCount } = useWishlist();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => { setHasMounted(true); }, []);
  const itemCls = 'flex h-full flex-1 min-w-0 flex-col items-center justify-center text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2 focus-visible:rounded hover:text-surface-ink';

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 flex h-14 w-full max-w-[100vw] items-center border-t border-border/60 bg-surface-snow pb-[env(safe-area-inset-bottom)] shadow-mp-header lg:hidden"
      style={{ boxSizing: 'border-box' }}
      aria-label="Mobile Bottom Navigation"
    >
      <Link
        href="/"
        className={cn(
          itemCls,
          isHomePathname(pathname) ? 'text-spark-500 font-medium' : 'text-surface-ink-muted',
        )}
        aria-label="Home"
      >
        <Home className="h-5 w-5 mb-0.5 shrink-0" />
        <span>Home</span>
      </Link>

      <Link
        href="/categories"
        className={cn(
          itemCls,
          // startsWith, not ===, so a user browsing any /categories/[slug]
          // PLP still sees the tab they're conceptually inside as active.
          pathname.startsWith('/categories') ? 'text-spark-500 font-medium' : 'text-surface-ink-muted',
        )}
        aria-label="Categories"
      >
        <Grid3X3 className="h-5 w-5 mb-0.5 shrink-0" />
        <span>Categories</span>
      </Link>

      <button
        type="button"
        onClick={() => open()}
        className={cn(itemCls, 'text-surface-ink-muted')}
        aria-label="Search"
      >
        <Search className="h-5 w-5 mb-0.5 shrink-0" />
        <span>Search</span>
      </button>

      <Link
        href="/wishlist"
        className={cn(
          itemCls,
          pathname === '/wishlist' ? 'text-spark-500 font-medium' : 'text-surface-ink-muted',
        )}
        aria-label="Wishlist"
      >
        <div className="relative mb-0.5 shrink-0">
          <Heart className="h-5 w-5" />
          {hasMounted && wishlistCount > 0 && (
            <span className="absolute -right-2 -top-1.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-spark-500 text-[8px] font-bold text-white">
              {wishlistCount > 99 ? '99+' : wishlistCount}
              <span className="sr-only">items in wishlist</span>
            </span>
          )}
        </div>
        <span>Wishlist</span>
      </Link>

      <Link
        href="/account"
        className={cn(
          itemCls,
          pathname.startsWith('/account') ? 'text-spark-500 font-medium' : 'text-surface-ink-muted',
        )}
        aria-label="Account"
      >
        <User className="h-5 w-5 mb-0.5 shrink-0" />
        <span>Account</span>
      </Link>
    </nav>
  );
}
