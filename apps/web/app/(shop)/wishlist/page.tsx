'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@repo/ui/button';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { WishlistGrid, WishlistEmpty, WishlistShareButton } from '@/components/wishlist';

export default function WishlistPage() {
  const { items, isLoading, remove, moveToCart } = useWishlist();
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
      ) : isLoading ? (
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
