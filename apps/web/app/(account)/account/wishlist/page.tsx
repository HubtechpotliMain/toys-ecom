'use client';

import { PageIntro } from '@/components/account/ui/primitives';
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

  // The wishlist is a shopping surface, not a settings screen, so it keeps
  // the storefront's own product cards and grid — the same cards the
  // customer saved from. The count replaces the generic description: it is
  // the only fact about the list that is worth a line of its own.
  const description = isLoading
    ? undefined
    : items.length === 0
      ? undefined
      : `${items.length} item${items.length === 1 ? '' : 's'} saved`;

  return (
    <>
      <PageIntro
        title="Wishlist"
        description={description}
        backHref="/account"
        action={items.length > 0 ? <WishlistShareButton /> : undefined}
      />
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
