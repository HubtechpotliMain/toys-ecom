'use client';

import { useCallback, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cartApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useCartStore, useCartUI } from '@/stores/cart-store';
import { trackAddToCart } from '@/lib/analytics/events';
import { reportSearchConversion } from '@/lib/search/search-attribution';
import type { AddToCartInput, Cart, CartItem } from '@repo/types';

function getAuthContext() {
  return {
    token: clientAuth.getAccessToken(),
    guestId: clientAuth.ensureGuestId(),
  };
}

interface UndoEntry {
  item: CartItem;
  timeoutId: ReturnType<typeof setTimeout>;
}

/**
 * Add-to-cart only, for surfaces that show many products at once.
 *
 * Every product card used to call useCart(), which creates the cart query plus
 * eight mutation observers and subscribes to the whole cart store: ~12 React
 * Query observers per card, ~576 on a 48-card homepage, all created during
 * hydration and all re-rendered on every cart change (profiled live,
 * 24 Nov 2026). This is the same add mutation useCart() uses (one
 * implementation), with store selectors and nothing else.
 */
export function useAddToCart() {
  const queryClient = useQueryClient();
  const setCart = useCartStore((s) => s.setCart);
  const setLoading = useCartStore((s) => s.setLoading);
  const optimisticUpdate = useCartStore((s) => s.optimisticUpdate);
  const openCart = useCartUI((s) => s.openCart);

  const addMutation = useMutation({
    mutationFn: async (input: AddToCartInput) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.addItem(input, token, guestId);
      return res.data;
    },
    onMutate: async (input) => {
      setLoading(true);
      const previous = useCartStore.getState().cart ?? queryClient.getQueryData<Cart>(queryKeys.cart) ?? null;
      if (previous) {
        optimisticUpdate((items) => {
          const existing = items.find((i) => i.product.variantId === input.variantId);
          if (existing) {
            return items.map((i) =>
              i.product.variantId === input.variantId
                ? { ...i, quantity: i.quantity + input.quantity }
                : i,
            );
          }
          return items;
        });
      }
      return { previous };
    },
    onError: (_err, _input, ctx) => {
      if (ctx?.previous) {
        setCart(ctx.previous);
        queryClient.setQueryData(queryKeys.cart, ctx.previous);
      }
    },
    onSuccess: (data, input) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
      openCart();
      // add_to_cart / AddToCart — fired only after the server accepted the line.
      const line = data?.items?.find((i) => i.product.variantId === input.variantId);
      if (line) {
        trackAddToCart({
          id: line.product.slug,
          name: line.product.name,
          price: line.product.pricing.sellingPrice,
          quantity: input.quantity,
          brand: line.brandName,
        });
        // First-party search conversion, only if this product was opened from search.
        reportSearchConversion('add_to_cart', [line.product.slug]);
      }
    },
    onSettled: () => setLoading(false),
  });

  return {
    addItem: addMutation.mutate,
    isAdding: addMutation.isPending,
    addMutation,
  };
}

export function useCart() {
  const queryClient = useQueryClient();
  const { cart, setCart, setLoading, optimisticUpdate } = useCartStore();
  const { openCart } = useCartUI();
  const undoRef = useRef<UndoEntry | null>(null);
  const [undoItem, setUndoItem] = useState<CartItem | null>(null);

  const query = useQuery({
    queryKey: queryKeys.cart,
    queryFn: async () => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.getCart(token, guestId);
      setCart(res.data);
      return res.data;
    },
  });

  const clearUndo = useCallback(() => {
    if (undoRef.current) {
      clearTimeout(undoRef.current.timeoutId);
      undoRef.current = null;
    }
    setUndoItem(null);
  }, []);

  const scheduleUndo = useCallback((item: CartItem, restoredCart: Cart) => {
    clearUndo();
    setUndoItem(item);
    const timeoutId = setTimeout(() => {
      undoRef.current = null;
      setUndoItem(null);
    }, 5000);
    undoRef.current = { item, timeoutId };
    setCart(restoredCart);
    queryClient.setQueryData(queryKeys.cart, restoredCart);
  }, [clearUndo, queryClient, setCart]);

  const { addMutation } = useAddToCart();

  const updateMutation = useMutation({
    mutationFn: async ({ itemId, quantity }: { itemId: string; quantity: number }) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.updateItem(itemId, quantity, token, guestId);
      return res.data;
    },
    onMutate: async ({ itemId, quantity }) => {
      const previous = cart ?? query.data ?? null;
      if (previous) {
        optimisticUpdate((items) =>
          items.map((i) => (i.id === itemId ? { ...i, quantity } : i)),
        );
      }
      return { previous };
    },
    onError: (_err, _input, ctx) => {
      if (ctx?.previous) {
        setCart(ctx.previous);
        queryClient.setQueryData(queryKeys.cart, ctx.previous);
      }
    },
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.removeItem(itemId, token, guestId);
      return res.data;
    },
    onMutate: async (itemId) => {
      const previous = cart ?? query.data ?? null;
      const removed = previous?.items.find((i) => i.id === itemId);
      if (previous && removed) {
        const next: Cart = {
          ...previous,
          items: previous.items.filter((i) => i.id !== itemId),
          itemCount: previous.itemCount - removed.quantity,
        };
        setCart(next);
        queryClient.setQueryData(queryKeys.cart, next);
      }
      return { previous, removed };
    },
    onSuccess: (data, _itemId, ctx) => {
      if (ctx?.removed) scheduleUndo(ctx.removed, data!);
      else {
        setCart(data);
        queryClient.setQueryData(queryKeys.cart, data);
      }
    },
  });

  const undoRemove = useCallback(async () => {
    const entry = undoRef.current;
    if (!entry) return;
    clearUndo();
    addMutation.mutate({ variantId: entry.item.product.variantId, quantity: entry.item.quantity });
  }, [addMutation, clearUndo]);

  const saveForLaterMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.saveForLater(itemId, token, guestId);
      return res.data;
    },
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
    },
  });

  const restoreSavedMutation = useMutation({
    mutationFn: async (savedId: string) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.restoreSaved(savedId, token, guestId);
      return res.data;
    },
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
    },
  });

  const removeSavedMutation = useMutation({
    mutationFn: async (savedId: string) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.removeSaved(savedId, token, guestId);
      return res.data;
    },
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
    },
  });

  const applyCouponMutation = useMutation({
    mutationFn: async (code: string) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.applyCoupon(code, token, guestId);
      return res.data;
    },
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
    },
  });

  const removeCouponMutation = useMutation({
    mutationFn: async () => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.removeCoupon(token, guestId);
      return res.data;
    },
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
    },
  });

  // "Insufficient stock" (and other 4xx rejections) previously reverted the
  // optimistic add silently — the item briefly appeared then vanished with
  // no explanation. Surface a real message the caller can render.
  const addError =
    addMutation.error instanceof ApiClientError ? addMutation.error.message : null;

  return {
    cart: cart ?? query.data ?? null,
    isLoading: query.isLoading,
    isAdding: addMutation.isPending,
    addError,
    resetAddError: addMutation.reset,
    undoItem,
    undoRemove,
    addItem: addMutation.mutate,
    updateItem: updateMutation.mutate,
    removeItem: removeMutation.mutate,
    saveForLater: saveForLaterMutation.mutate,
    restoreSaved: restoreSavedMutation.mutate,
    removeSaved: removeSavedMutation.mutate,
    applyCoupon: applyCouponMutation.mutate,
    removeCoupon: removeCouponMutation.mutate,
    isApplyingCoupon: applyCouponMutation.isPending,
    couponRequestError: applyCouponMutation.error instanceof ApiClientError ? applyCouponMutation.error.message : null,
    refetch: query.refetch,
  };
}
