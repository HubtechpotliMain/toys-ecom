'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cartApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useCartStore, useCartUI } from '@/stores/cart-store';
import type { AddToCartInput } from '@repo/types';

function getAuthContext() {
  return {
    token: clientAuth.getAccessToken(),
    guestId: clientAuth.ensureGuestId(),
  };
}

export function useCart() {
  const queryClient = useQueryClient();
  const { cart, setCart, setLoading } = useCartStore();
  const { openCart } = useCartUI();

  const query = useQuery({
    queryKey: queryKeys.cart,
    queryFn: async () => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.getCart(token, guestId);
      setCart(res.data);
      return res.data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async (input: AddToCartInput) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.addItem(input, token, guestId);
      return res.data;
    },
    onMutate: () => setLoading(true),
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
      openCart();
    },
    onSettled: () => setLoading(false),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ itemId, quantity }: { itemId: string; quantity: number }) => {
      const { token, guestId } = getAuthContext();
      const res = await cartApi.updateItem(itemId, quantity, token, guestId);
      return res.data;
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
    onSuccess: (data) => {
      setCart(data);
      queryClient.setQueryData(queryKeys.cart, data);
    },
  });

  return {
    cart: cart ?? query.data ?? null,
    isLoading: query.isLoading,
    isAdding: addMutation.isPending,
    addItem: addMutation.mutate,
    updateItem: updateMutation.mutate,
    removeItem: removeMutation.mutate,
    refetch: query.refetch,
  };
}
