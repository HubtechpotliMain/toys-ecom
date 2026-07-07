import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const MAX_COMPARE = 4;

export interface CompareEntry {
  productId: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  basePrice: string;
}

interface CompareUIState {
  isOpen: boolean;
  openCompare: () => void;
  closeCompare: () => void;
  toggleCompare: () => void;
}

interface CompareDataState {
  items: CompareEntry[];
  showDiffOnly: boolean;
  addItem: (item: CompareEntry) => boolean;
  removeItem: (productId: string) => void;
  clear: () => void;
  hasItem: (productId: string) => boolean;
  setShowDiffOnly: (v: boolean) => void;
}

export const useCompareUI = create<CompareUIState>((set) => ({
  isOpen: false,
  openCompare: () => set({ isOpen: true }),
  closeCompare: () => set({ isOpen: false }),
  toggleCompare: () => set((s) => ({ isOpen: !s.isOpen })),
}));

export const useCompareStore = create<CompareDataState>()(
  persist(
    (set, get) => ({
      items: [],
      showDiffOnly: false,
      addItem: (item) => {
        const current = get().items;
        if (current.some((i) => i.productId === item.productId)) return true;
        if (current.length >= MAX_COMPARE) return false;
        set({ items: [...current, item] });
        return true;
      },
      removeItem: (productId) =>
        set((s) => ({ items: s.items.filter((i) => i.productId !== productId) })),
      clear: () => set({ items: [] }),
      hasItem: (productId) => get().items.some((i) => i.productId === productId),
      setShowDiffOnly: (showDiffOnly) => set({ showDiffOnly }),
    }),
    { name: 'toy-compare', partialize: (s) => ({ items: s.items }) },
  ),
);
