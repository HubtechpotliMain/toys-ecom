import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface DeliveryLocation {
  pincode: string;
  city: string;
  state: string;
  district: string | null;
}

interface LocationState {
  location: DeliveryLocation | null;
  /** How `location` was set — lets auto-prefill logic avoid stomping an explicit customer choice. */
  source: 'manual' | 'account_default' | null;
  isModalOpen: boolean;
  /** True once the persisted value has been read from localStorage (avoids a hydration race
   *  where auto-prefill logic runs against the pre-rehydration `null` and overwrites a
   *  previously-saved location). */
  hasHydrated: boolean;
  openModal: () => void;
  closeModal: () => void;
  setLocation: (location: DeliveryLocation, source?: 'manual' | 'account_default') => void;
  clearLocation: () => void;
  _setHasHydrated: () => void;
}

/**
 * Site-wide delivery pincode, reused across header / PDP / cart / checkout so the customer is
 * only ever asked once. Persisted to localStorage (not a cookie) — this is a UX convenience,
 * not an identity signal, and never holds precise geolocation, only the resolved pincode.
 */
export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      location: null,
      source: null,
      isModalOpen: false,
      hasHydrated: false,
      openModal: () => set({ isModalOpen: true }),
      closeModal: () => set({ isModalOpen: false }),
      setLocation: (location, source = 'manual') => set({ location, source, isModalOpen: false }),
      clearLocation: () => set({ location: null, source: null }),
      _setHasHydrated: () => set({ hasHydrated: true }),
    }),
    {
      name: 'toy-location',
      partialize: (s) => ({ location: s.location, source: s.source }),
      onRehydrateStorage: () => (state) => {
        state?._setHasHydrated();
      },
    },
  ),
);
