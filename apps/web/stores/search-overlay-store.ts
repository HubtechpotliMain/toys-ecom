import { create } from 'zustand';

interface SearchOverlayState {
  isOpen: boolean;
  /** Text the search screen opens with (the current results page's query). */
  initialQuery: string;
  /** The query of the results page on screen, shown in the header search box. */
  currentQuery: string;
  open: (initialQuery?: string) => void;
  close: () => void;
  setCurrentQuery: (q: string) => void;
}

export const useSearchOverlay = create<SearchOverlayState>((set, get) => ({
  isOpen: false,
  initialQuery: '',
  currentQuery: '',
  open: (initialQuery) => set({ isOpen: true, initialQuery: initialQuery ?? get().currentQuery }),
  close: () => set({ isOpen: false }),
  setCurrentQuery: (currentQuery) => set({ currentQuery }),
}));
