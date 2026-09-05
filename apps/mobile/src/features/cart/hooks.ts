import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Cart } from '@repo/types';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { analytics } from '@/core/analytics/analytics';
import { errorMessage } from '@/core/api/errors';
import { toast } from '@/core/ui';
import { cartApi, type CartPreviewParams } from './api';
import { useAuthStore } from '@/features/auth/store';

/** Cart is always fresh: prices/stock are server truth. */
export function useCart() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.cart.current,
    queryFn: ({ signal }) => cartApi.get(signal),
    staleTime: STALE.none,
    gcTime: STALE.day,
    enabled: status !== 'restoring',
  });
}

export function useCartCount() {
  const { data } = useCart();
  return data?.itemCount ?? 0;
}

export function useCartPreview(params: CartPreviewParams, enabled = true) {
  return useQuery({
    queryKey: qk.cart.preview(params as Record<string, unknown>),
    queryFn: ({ signal }) => cartApi.preview(params, signal),
    staleTime: STALE.none,
    enabled,
  });
}

/**
 * Cart writes are NOT optimistic: the server recalculates totals, enforces
 * stock and max quantity, and the response replaces the cache directly, so
 * there is no rollback path to get wrong.
 */
function useCartMutation<TVars>(fn: (vars: TVars) => Promise<Cart>, opts: { onSuccess?: (cart: Cart, vars: TVars) => void; errorFallback?: string } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (cart, vars) => {
      qc.setQueryData(qk.cart.current, cart);
      void qc.invalidateQueries({ queryKey: ['cart', 'preview'] });
      opts.onSuccess?.(cart, vars);
    },
    onError: (err) => toast.error(errorMessage(err, opts.errorFallback)),
  });
}

export function useAddToCart() {
  return useCartMutation(({ variantId, quantity }: { variantId: string; quantity: number; productId?: string; slug?: string; value?: number }) => cartApi.addItem(variantId, quantity), {
    onSuccess: (_cart, vars) => {
      analytics.track('add_to_cart', { variantId: vars.variantId, productId: vars.productId, slug: vars.slug, quantity: vars.quantity, value: vars.value, currency: 'INR' });
    },
    errorFallback: "Couldn't add to cart. Please try again.",
  });
}

export function useUpdateCartItem() {
  return useCartMutation(({ itemId, quantity }: { itemId: string; quantity: number }) => cartApi.updateItem(itemId, quantity));
}

export function useRemoveCartItem() {
  return useCartMutation(({ itemId }: { itemId: string; variantId?: string }) => cartApi.removeItem(itemId), {
    onSuccess: (_c, vars) => analytics.track('remove_from_cart', { variantId: vars.variantId }),
  });
}

export function useSaveForLater() {
  return useCartMutation(({ itemId }: { itemId: string }) => cartApi.saveForLater(itemId));
}

export function useRestoreSaved() {
  return useCartMutation(({ savedId }: { savedId: string }) => cartApi.restoreSaved(savedId));
}

export function useRemoveSaved() {
  return useCartMutation(({ savedId }: { savedId: string }) => cartApi.removeSaved(savedId));
}

export function useApplyCoupon() {
  return useCartMutation(({ code }: { code: string }) => cartApi.applyCoupon(code), {
    onSuccess: (cart, vars) => {
      if (cart.appliedCoupon) {
        analytics.track('coupon_applied', { code: vars.code });
        toast.success(`Coupon ${cart.appliedCoupon.code} applied`);
      } else {
        analytics.track('coupon_failed', { code: vars.code });
        toast.error("This coupon can't be applied to your cart.");
      }
    },
    errorFallback: "That coupon didn't work.",
  });
}

export function useRemoveCoupon() {
  return useCartMutation(() => cartApi.removeCoupon());
}

export function useUpdateCartMeta() {
  return useCartMutation((meta: { giftMessage?: string; specialInstructions?: string; giftWrap?: boolean }) => cartApi.updateMeta(meta));
}
