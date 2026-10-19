'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { checkoutApi, paymentApi } from '@/lib/api';
import { openCashfreeCheckout } from '@/lib/cashfree-checkout';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useCheckoutStore } from '@/stores/checkout-store';
import type { Address, CreateOrderInput } from '@repo/types';
import { useAuth } from '@/hooks/use-auth';
import {
  isConfirmedPurchase,
  markPurchaseConfirmed,
  rememberPlacedOrder,
  toPurchaseOrder,
} from '@/lib/analytics/events';

function authContext() {
  return { token: clientAuth.getAccessToken(), guestId: clientAuth.ensureGuestId() };
}

export function useCheckout() {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const store = useCheckoutStore();

  const validateMutation = useMutation({
    // `paymentMethod` lets a caller price the method the shopper has just
    // picked: `store` is this render's snapshot, so reading it right after
    // setPaymentMethod would still price the previous choice.
    mutationFn: async (opts?: { paymentMethod?: 'online' | 'cod' }) => {
      const { token, guestId } = authContext();
      if (!store.shippingAddress) throw new Error('Shipping address required');
      const res = await checkoutApi.validate(
        {
          shippingAddress: store.shippingAddress as Address,
          billingAddress: store.billingSameAsShipping
            ? (store.shippingAddress as Address)
            : (store.billingAddress as Address | undefined),
          couponCode: store.couponCode || undefined,
          pincode: store.pincode || store.shippingAddress.postalCode,
          giftWrap: store.giftWrap,
          buyNowVariantId: store.buyNowVariantId || undefined,
          buyNowQuantity: store.buyNowQuantity || undefined,
          // The server prices the COD handling fee; the summary shows its number.
          paymentMethod: opts?.paymentMethod ?? store.paymentMethod,
        },
        token,
        guestId,
      );
      // A shopper toggling COD ↔ online quickly can have responses land out of
      // order; never let a price for a method they have since left overwrite
      // the summary.
      if (opts?.paymentMethod && useCheckoutStore.getState().paymentMethod !== opts.paymentMethod) {
        return res.data;
      }
      store.setValidation(res.data);
      return res.data;
    },
  });

  const placeOrderMutation = useMutation({
    mutationFn: async () => {
      const { token, guestId } = authContext();
      if (!store.shippingAddress) throw new Error('Shipping address required');
      const input: CreateOrderInput = {
        shippingAddress: store.shippingAddress as Address,
        billingAddress: store.billingSameAsShipping
          ? (store.shippingAddress as Address)
          : (store.billingAddress as Address | undefined),
        couponCode: store.couponCode || undefined,
        idempotencyKey: store.idempotencyKey,
        notes: store.notes || undefined,
        guestPhone: !isAuthenticated ? store.guestPhone : undefined,
        paymentMethod: store.paymentMethod,
        giftWrap: store.giftWrap,
        giftMessage: store.giftMessage || undefined,
        pincode: store.pincode || store.shippingAddress.postalCode,
        buyNowVariantId: store.buyNowVariantId || undefined,
        buyNowQuantity: store.buyNowQuantity || undefined,
      };
      const res = await checkoutApi.createOrder(input, token, guestId);
      if (!res.data) throw new Error('Failed to create order');
      store.setOrderId(res.data.id);
      // The server's order (its items, its totals) is what Purchase reports —
      // never the browser cart, which for Buy Now is a different basket.
      // Not reportable until the server confirms it below.
      rememberPlacedOrder(toPurchaseOrder(res.data, store.couponCode || null));
      return res.data;
    },
  });

  const completeCheckout = useCallback(async () => {
    // Guard against a double-submit creating two orders / two payment sessions.
    if (placeOrderMutation.isPending) {
      throw new Error('Your order is already being placed. Please wait a moment.');
    }
    const order = await placeOrderMutation.mutateAsync();
    const { token, guestId } = authContext();
    if (store.paymentMethod === 'cod') {
      if (order.status === 'cancelled' || order.status === 'refunded') {
        store.rotateAttempt();
        throw new Error("We couldn't complete this order. Please try placing the order again.");
      }
      const res = await checkoutApi.confirmCod(
        order.id,
        store.guestPhone || undefined,
        token,
        guestId,
      );
      const confirmed = res.data ?? order;
      // The COD response carries the final charges (the handling fee is bound
      // at confirmation), so the stashed order is refreshed from it first.
      if (isConfirmedPurchase(confirmed)) {
        rememberPlacedOrder(toPurchaseOrder(confirmed, store.couponCode || null));
        markPurchaseConfirmed(confirmed.orderNumber);
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      store.reset();
      return { type: 'cod' as const, order: confirmed };
    }
    const session = await paymentApi.createSession(
      order.id,
      store.guestPhone || undefined,
      token,
      guestId,
    );
    if (!session.data) throw new Error('Could not start payment. Please try again.');
    // Throws PaymentWindowClosedError when the shopper dismisses the modal —
    // the caller turns that into guidance, not an error, and the saved order
    // stays payable via the same Pay button.
    const outcome = await openCashfreeCheckout(session.data);
    return { type: 'online' as const, order, orderId: order.id, outcome };
  }, [placeOrderMutation, queryClient, store]);

  const verifyPayment = useCallback(
    async (orderId: string) => {
      const { token, guestId } = authContext();
      const res = await paymentApi.verify(orderId, store.guestPhone || undefined, token, guestId);
      if (res.data?.paymentStatus === 'captured') {
        if (res.data.orderNumber) markPurchaseConfirmed(res.data.orderNumber);
        queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        store.reset();
      }
      return res.data;
    },
    [queryClient, store],
  );

  return {
    ...store,
    isAuthenticated,
    validateCheckout: (opts?: { paymentMethod?: 'online' | 'cod' }) => validateMutation.mutateAsync(opts),
    isValidating: validateMutation.isPending,
    completeCheckout,
    verifyPayment,
    isPlacing: placeOrderMutation.isPending,
  };
}
