'use client';

import { useEffect, useState } from 'react';
import { useCartStore } from '@/stores/cart-store';

/**
 * Whether the selected variant is already in the cart.
 *
 * Drives the "Go to cart" state of the buy box and the sticky bar, so a shopper
 * who has just added the toy sees where to go next instead of a second "Add to
 * Cart" that would silently add another unit.
 *
 * Reads the cart store with a boolean selector rather than calling `useCart()`:
 * that hook builds a full set of mutations per caller, and both purchase
 * surfaces already hold one.
 *
 * Always false on the server and on the first client render. The cart is
 * restored from localStorage, which the ISR HTML can never know about — reading
 * it during hydration would make the button text differ between server and
 * client.
 */
export function useVariantInCart(variantId: string | null | undefined): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const inCart = useCartStore((s) =>
    Boolean(variantId && s.cart?.items?.some((item) => item.product.variantId === variantId)),
  );
  return mounted && inCart;
}

/**
 * Bottom offset shared by everything that floats above the mobile purchase bar
 * (cookie notice, toy guide panel). The bar publishes its live height here; when
 * it is hidden — or on routes without one — the property is absent and each
 * consumer falls back to its own default (the bottom nav's height).
 *
 * One CSS custom property instead of copied rem literals: the bar slides away
 * while the in-page buttons are visible, and a fixed offset either left the
 * notice floating 68px above nothing or, before that, tucked underneath the
 * bar where it could not be tapped.
 */
export const BOTTOM_OFFSET_VAR = '--kj-bottom-chrome';
