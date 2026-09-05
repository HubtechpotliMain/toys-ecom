'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@repo/ui/button';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { WishlistGrid, WishlistEmpty, WishlistShareButton } from '@/components/wishlist';

export default function WishlistPage() {
  const { items, isLoading, remove, moveToCart } = useWishlist();
  // The wishlist query is idle during SSR (no data, not loading) but fetching
  // on the client's first render, so the server painted the empty state while
  // the client painted the skeleton — a hydration mismatch (#418) on every
  // visit. Both sides now render the skeleton until the component has mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const showSkeleton = !mounted || (isLoading && items.length === 0);
  const { addItem } = useCart();
  const { isAuthenticated } = useAuth();

  const inStock = items.filter((i) => i.card.inStock);
  const moveAll = () => {
    for (const item of inStock) handleMoveToCart(item);
  };

  const handleMoveToCart = (item: (typeof items)[number]) => {
    if (isAuthenticated && !item.id.startsWith('guest-')) {
      moveToCart(item.id);
    } else {
      addItem({ variantId: item.variantId, quantity: 1 });
      remove(item);
    }
  };

  return (
    <>
      <PageHeader
        title="Wishlist"
        description={items.length ? `${items.length} saved item${items.length !== 1 ? 's' : ''}` : 'Items you love'}
      >
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {inStock.length > 1 ? (
              <Button type="button" size="sm" className="min-h-10" onClick={moveAll}>
                Move all to cart ({inStock.length})
              </Button>
            ) : null}
            <WishlistShareButton />
          </div>
        )}
      </PageHeader>

      {!isAuthenticated && (
        <p className="mb-6 rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
          Sign in to sync your wishlist across devices.{' '}
          <Link href="/login?redirect=/wishlist" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      )}

      {items.length > 0 ? (
        <WishlistGrid
          items={items}
          loading={isLoading}
          onMoveToCart={handleMoveToCart}
          onRemove={remove}
        />
      ) : showSkeleton ? (
        <WishlistGrid items={[]} loading onMoveToCart={() => {}} onRemove={() => {}} />
      ) : (
        <WishlistEmpty />
      )}

      {items.length > 0 && (
        <div className="mt-8 flex justify-center">
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/explore">Continue shopping</Link>
          </Button>
        </div>
      )}
    </>
  );
}
