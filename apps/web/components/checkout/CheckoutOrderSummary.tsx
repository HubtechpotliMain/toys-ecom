'use client';

import { CartSummary } from '@/components/cart/CartSummary';
import { FreeShippingBar } from '@/components/cart/FreeShippingBar';
import type { Cart, CheckoutValidation } from '@repo/types';

interface CheckoutOrderSummaryProps {
  cart: Cart;
  validation: CheckoutValidation | null;
}

export function CheckoutOrderSummary({ cart, validation }: CheckoutOrderSummaryProps) {
  const displayCart = validation?.cart ?? cart;
  return (
    <div className="space-y-4">
      <FreeShippingBar subtotal={displayCart.subtotal} totals={displayCart.totals} />
      <CartSummary cart={displayCart} showCheckout={false} />
      {validation && (
        <div className="rounded-friendly border border-border/60 bg-surface-snow p-4 text-body-sm shadow-soft" aria-live="polite">
          <div className="flex justify-between font-semibold">
            <span>Total</span>
            <span>₹{validation.totalAmount}</span>
          </div>
        </div>
      )}
    </div>
  );
}
