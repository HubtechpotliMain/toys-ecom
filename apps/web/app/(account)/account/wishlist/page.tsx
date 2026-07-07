'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/common/PageHeader';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { WishlistGrid, WishlistEmpty, WishlistShareButton } from '@/components/wishlist';

export default function AccountWishlistPage() {
  const { items, isLoading, remove, moveToCart } = useWishlist();
  const { addItem } = useCart();
  const { isAuthenticated } = useAuth();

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
      <PageHeader title="Wishlist" description="Items you've saved for later">
        {items.length > 0 && <WishlistShareButton />}
      </PageHeader>
      {items.length > 0 ? (
        <WishlistGrid items={items} loading={isLoading} onMoveToCart={handleMoveToCart} onRemove={remove} />
      ) : isLoading ? (
        <WishlistGrid items={[]} loading onMoveToCart={() => {}} onRemove={() => {}} />
      ) : (
        <WishlistEmpty />
      )}
    </>
  );
}
