'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Grid3X3, Search, Heart, User } from 'lucide-react';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { useWishlist } from '@/hooks/use-wishlist';
import { cn } from '@/lib/utils';

export function MobileBottomNav() {
  const pathname = usePathname();
  const open = useSearchOverlay((s) => s.open);
  const { count: wishlistCount } = useWishlist();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 flex h-14 w-full items-center justify-around bg-surface-snow border-t border-border/60 pb-[env(safe-area-inset-bottom)] shadow-mp-header lg:hidden"
      aria-label="Mobile Bottom Navigation"
    >
      <Link
        href="/"
        className={cn(
          'flex h-full w-14 flex-col items-center justify-center text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2 focus-visible:rounded hover:text-surface-ink',
          pathname === '/' ? 'text-spark-500 font-medium' : 'text-surface-ink-muted'
        )}
        aria-label="Home"
      >
        <Home className="h-5 w-5 mb-0.5" />
        <span>Home</span>
      </Link>

      <Link
        href="/categories"
        className={cn(
          'flex h-full w-14 flex-col items-center justify-center text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2 focus-visible:rounded hover:text-surface-ink',
          pathname === '/categories' ? 'text-spark-500 font-medium' : 'text-surface-ink-muted'
        )}
        aria-label="Categories"
      >
        <Grid3X3 className="h-5 w-5 mb-0.5" />
        <span>Categories</span>
      </Link>

      <button
        type="button"
        onClick={() => open()}
        className="flex h-full w-14 flex-col items-center justify-center text-[10px] text-surface-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2 focus-visible:rounded hover:text-surface-ink"
        aria-label="Search"
      >
        <Search className="h-5 w-5 mb-0.5" />
        <span>Search</span>
      </button>

      <Link
        href="/wishlist"
        className={cn(
          'relative flex h-full w-14 flex-col items-center justify-center text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2 focus-visible:rounded hover:text-surface-ink',
          pathname === '/wishlist' ? 'text-spark-500 font-medium' : 'text-surface-ink-muted'
        )}
        aria-label="Wishlist"
      >
        <div className="relative mb-0.5">
          <Heart className="h-5 w-5" />
          {wishlistCount > 0 && (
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
          'flex h-full w-14 flex-col items-center justify-center text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2 focus-visible:rounded hover:text-surface-ink',
          pathname.startsWith('/account') ? 'text-spark-500 font-medium' : 'text-surface-ink-muted'
        )}
        aria-label="Account"
      >
        <User className="h-5 w-5 mb-0.5" />
        <span>Account</span>
      </Link>
    </nav>
  );
}
