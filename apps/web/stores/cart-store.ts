import type { Cart, CartItem } from '@repo/types';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface CartUIState {
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
}

interface CartDataState {
  cart: Cart | null;
  isLoading: boolean;
  setCart: (cart: Cart | null) => void;
  setLoading: (loading: boolean) => void;
  optimisticUpdate: (updater: (items: CartItem[]) => CartItem[]) => void;
}

export const useCartUI = create<CartUIState>((set) => ({
  isOpen: false,
  openCart: () => set({ isOpen: true }),
  closeCart: () => set({ isOpen: false }),
  toggleCart: () => set((s) => ({ isOpen: !s.isOpen })),
}));

export const useCartStore = create<CartDataState>()(
  persist(
    (set, get) => ({
      cart: null,
      isLoading: false,
      setCart: (cart) => set({ cart }),
      setLoading: (isLoading) => set({ isLoading }),
      optimisticUpdate: (updater) => {
        const current = get().cart;
        if (!current) return;
        const items = updater(current.items);
        const subtotal = items
          .reduce(
            (sum, item) => sum + parseFloat(item.product.pricing.sellingPrice) * item.quantity,
            0,
          )
          .toFixed(2);
        set({
          cart: {
            ...current,
            items,
            itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
            subtotal,
          },
        });
      },
    }),
    {
      name: 'toy-cart',
      partialize: (state) => ({ cart: state.cart }),
    },
  ),
);
