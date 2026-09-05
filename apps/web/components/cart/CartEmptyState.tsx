'use client';

import Link from 'next/link';
import { ShoppingBag, LayoutGrid, Compass, Heart } from 'lucide-react';
import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { CartRecommendations } from '@/components/cart/CartRecommendations';

const QUICK_LINKS = [
  { href: '/categories', label: 'Shop by category', icon: LayoutGrid },
  { href: '/explore', label: 'Explore toys', icon: Compass },
  { href: '/wishlist', label: 'Your wishlist', icon: Heart },
] as const;

/**
 * An empty cart is a browsing moment, not a dead end: a clear message, three
 * ways back into the catalogue, and the same recommendation rail the filled
 * cart uses (one API call, already cached by react-query).
 */
export function CartEmptyState() {
  return (
    <div className="pb-8">
      <EmptyStateIllustrated
        title="Your cart is empty"
        description="Everything you add will be saved here, ready when you are."
        icon={ShoppingBag}
        primaryAction={{ label: 'Start shopping', href: '/products' }}
      />
      <nav aria-label="Quick links" className="-mt-6 flex flex-wrap justify-center gap-2">
        {QUICK_LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface-snow px-4 text-sm font-medium text-foreground transition-colors hover:border-spark-500 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon className="h-4 w-4 text-joy-700" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-10">
        <CartRecommendations />
      </div>
    </div>
  );
}
