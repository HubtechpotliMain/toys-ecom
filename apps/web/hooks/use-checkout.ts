'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { checkoutApi, paymentApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useCheckoutStore } from '@/stores/checkout-store';
import type { Address, CreateOrderInput } from '@repo/types';
import { useAuth } from '@/hooks/use-auth';

function authContext() {
  return { token: clientAuth.getAccessToken(), guestId: clientAuth.ensureGuestId() };
}

export function useCheckout() {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const store = useCheckoutStore();

  const validateMutation = useMutation({
    mutationFn: async () => {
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
        },
        token,
        guestId,
      );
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
        guestEmail: !isAuthenticated ? store.guestEmail : undefined,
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
      return res.data;
    },
  });

  const launchCashfree = useCallback(
    async (
      orderId: string,
      paymentSessionId: string,
      paymentEnv: 'sandbox' | 'production',
    ) => {
      // The SDK mode MUST match the environment the session was created in on
      // the backend, otherwise Cashfree rejects it with
      // `payment_session_id_invalid`. We trust the backend-provided env and
      // only fall back to the public env var / sandbox if it is ever missing.
      const mode =
        paymentEnv ??
        (process.env.NEXT_PUBLIC_CASHFREE_ENV === 'production' ? 'production' : 'sandbox');
      const { load } = await import('@cashfreepayments/cashfree-js');
      const cashfree = await load({ mode });
      const result = await cashfree.checkout({ paymentSessionId, redirectTarget: '_modal' });
      // In `_modal` mode the SDK resolves (rather than rejects) with an error
      // object when it cannot open the payment — surface it instead of leaving
      // the shopper staring at a modal that silently failed.
      if (result && 'error' in result && result.error) {
        throw new Error(
          result.error.message || 'We could not open the payment window. Please try again.',
        );
      }
      return orderId;
    },
    [],
  );

  const completeCheckout = useCallback(async () => {
    // Guard against a double-submit creating two orders / two payment sessions.
    if (placeOrderMutation.isPending) {
      throw new Error('Your order is already being placed. Please wait a moment.');
    }
    const order = await placeOrderMutation.mutateAsync();
    const { token, guestId } = authContext();
    if (store.paymentMethod === 'cod') {
      const res = await checkoutApi.confirmCod(
        order.id,
        store.guestEmail || undefined,
        token,
        guestId,
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      store.reset();
      return { type: 'cod' as const, order: res.data ?? order };
    }
    const session = await paymentApi.createSession(
      order.id,
      store.guestEmail || undefined,
      store.buyNowVariantId || undefined,
      store.buyNowQuantity || undefined,
      token,
      guestId,
    );
    const sessionId = session.data?.paymentSessionId;
    if (!sessionId || typeof sessionId !== 'string') {
      throw new Error('Could not start payment. Please try again.');
    }
    await launchCashfree(
      order.id,
      sessionId,
      session.data?.paymentEnv ??
        (process.env.NEXT_PUBLIC_CASHFREE_ENV === 'production' ? 'production' : 'sandbox'),
    );
    return { type: 'online' as const, order, orderId: order.id };
  }, [launchCashfree, placeOrderMutation, queryClient, store]);

  const verifyPayment = useCallback(
    async (orderId: string) => {
      const { token, guestId } = authContext();
      const res = await paymentApi.verify(orderId, store.guestEmail || undefined, token, guestId);
      if (res.data?.paymentStatus === 'captured') {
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
    validateCheckout: validateMutation.mutateAsync,
    isValidating: validateMutation.isPending,
    completeCheckout,
    verifyPayment,
    isPlacing: placeOrderMutation.isPending,
  };
}
