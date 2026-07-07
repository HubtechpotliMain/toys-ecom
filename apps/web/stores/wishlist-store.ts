import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { WishlistItem } from '@repo/types';

interface WishlistUIState {
  isOpen: boolean;
  openWishlist: () => void;
  closeWishlist: () => void;
}

export interface GuestWishlistItem {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  price: string;
  compareAtPrice: string | null;
  imageUrl: string | null;
  brandName: string | null;
}

interface WishlistGuestState {
  guestItems: GuestWishlistItem[];
  recentlyAdded: string[];
  addGuestItem: (item: GuestWishlistItem) => void;
  removeGuestItem: (variantId: string) => void;
  clearGuest: () => void;
  isGuestWishlisted: (variantId: string) => boolean;
  toWishlistItems: () => WishlistItem[];
}

export const useWishlistUI = create<WishlistUIState>((set) => ({
  isOpen: false,
  openWishlist: () => set({ isOpen: true }),
  closeWishlist: () => set({ isOpen: false }),
}));

export const useWishlistStore = create<WishlistGuestState>()(
  persist(
    (set, get) => ({
      guestItems: [],
      recentlyAdded: [],
      addGuestItem: (item) =>
        set((s) => ({
          guestItems: s.guestItems.some((g) => g.variantId === item.variantId)
            ? s.guestItems
            : [...s.guestItems, item],
          recentlyAdded: [item.variantId, ...s.recentlyAdded].slice(0, 8),
        })),
      removeGuestItem: (variantId) =>
        set((s) => ({
          guestItems: s.guestItems.filter((g) => g.variantId !== variantId),
        })),
      clearGuest: () => set({ guestItems: [], recentlyAdded: [] }),
      isGuestWishlisted: (variantId) => get().guestItems.some((g) => g.variantId === variantId),
      toWishlistItems: () =>
        get().guestItems.map((g, i) => ({
          id: `guest-${g.variantId}`,
          variantId: g.variantId,
          productId: g.productId,
          productName: g.productName,
          productSlug: g.productSlug,
          price: g.price,
          compareAtPrice: g.compareAtPrice,
          variantAttributes: {},
          imageUrl: g.imageUrl,
          brandName: g.brandName,
          inStock: true,
          lowStock: false,
          rating: null,
          reviewCount: 0,
          addedAt: new Date().toISOString(),
          priceAtAdd: g.price,
          offerBadge: null,
        })),
    }),
    { name: 'toy-wishlist-guest' },
  ),
);
