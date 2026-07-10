'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Menu, ShoppingCart, Heart, Bell, Scale } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { cartBump, wishlistHeart } from '@repo/ui/motion';
import { SearchBar } from '@/components/search/SearchBar';
import { MegaMenu } from '@/components/layout/MegaMenu';
import { MobileNav } from '@/components/layout/MobileNav';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { FloatingSearch } from '@/components/search/FloatingSearch';
import { useCartUI } from '@/stores/cart-store';
import { useCompareUI } from '@/stores/compare-store';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompareStore } from '@/stores/compare-store';
import { useCart } from '@/hooks/use-cart';
import { useNotifications } from '@/hooks/use-notifications';
import { useNotificationUI } from '@/stores/notification-store';
import { catalogApi, discoveryApi } from '@/lib/api';
import { MAIN_NAV, SITE_NAME } from '@/lib/navigation';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { openCart } = useCartUI();
  const { openCompare } = useCompareUI();
  const { cart } = useCart();
  const { count: wishlistCount } = useWishlist();
  const compareCount = useCompareStore((s) => s.items.length);
  const { unreadCount } = useNotifications();
  const { openNotifications } = useNotificationUI();
  const itemCount = cart?.itemCount ?? 0;

  const { data: discovery = null } = useQuery({
    queryKey: queryKeys.discovery.nav,
    queryFn: async () => (await discoveryApi.getNav()).data ?? null,
  });

  const { data: brands = [] } = useQuery({
    queryKey: queryKeys.brands,
    queryFn: async () => (await catalogApi.getBrands()).data ?? [],
  });

  return (
    <>
      <header className="sticky top-0 z-sticky h-16 border-b border-border/60 bg-surface-cloud/80 shadow-soft backdrop-blur-md supports-[backdrop-filter]:bg-surface-cloud/70">
        <div className="container mx-auto px-4">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex items-center gap-2 lg:gap-4">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <Link href="/" className="shrink-0" aria-label={SITE_NAME}>
                <BrandLogo className="h-11 w-auto sm:h-12" />
              </Link>
              <MegaMenu discovery={discovery} brands={brands} />
            </div>

            <nav className="hidden items-center gap-5 xl:flex" aria-label="Primary">
              {MAIN_NAV.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-body-sm font-medium text-muted-foreground transition-swift transition-colors hover:text-joy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-button px-1 py-0.5"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="hidden flex-1 max-w-md lg:block">
              <SearchBar />
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <FloatingSearch />
              <motion.div whileTap={wishlistHeart.tap}>
                <Button variant="ghost" size="icon" className="relative" asChild>
                  <Link href="/wishlist" aria-label={`Wishlist${wishlistCount ? `, ${wishlistCount} items` : ''}`}>
                    <Heart className="h-6 w-6" />
                    {wishlistCount > 0 && (
                      <Badge className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center p-0 text-xs">
                        {wishlistCount > 99 ? '99+' : wishlistCount}
                      </Badge>
                    )}
                  </Link>
                </Button>
              </motion.div>
              <Button variant="ghost" size="icon" className="relative" onClick={openCompare} aria-label={`Compare${compareCount ? `, ${compareCount} products` : ''}`}>
                <Scale className="h-6 w-6" />
                {compareCount > 0 && (
                  <Badge className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center p-0 text-xs">
                    {compareCount}
                  </Badge>
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="relative"
                onClick={openNotifications}
                aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
              >
                <Bell className="h-6 w-6" />
                {unreadCount > 0 && (
                  <Badge className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center p-0 text-[10px]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Badge>
                )}
              </Button>
              <ProfileMenu />
              <motion.div key={itemCount} animate={itemCount > 0 ? cartBump : undefined}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative"
                  onClick={openCart}
                  aria-label={`Cart with ${itemCount} items`}
                >
                  <ShoppingCart className="h-6 w-6" />
                  {itemCount > 0 && (
                    <Badge className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center p-0 text-xs">
                      {itemCount > 99 ? '99+' : itemCount}
                    </Badge>
                  )}
                </Button>
              </motion.div>
            </div>
          </div>
        </div>
      </header>

      <MobileNav open={mobileOpen} onClose={() => setMobileOpen(false)} discovery={discovery} />
    </>
  );
}
