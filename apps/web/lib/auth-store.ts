import { create } from 'zustand';

interface AuthState {
  accessToken: string | null;
  /** True once the boot-time session-restore attempt (success or failure) has settled. */
  hasHydrated: boolean;
  setAccessToken: (token: string | null) => void;
  setHasHydrated: (value: boolean) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  hasHydrated: false,
  setAccessToken: (token) => set({ accessToken: token }),
  setHasHydrated: (value) => set({ hasHydrated: value }),
  clear: () => set({ accessToken: null }),
}));

export function getAccessToken(): string | null {
  return useAuthStore.getState().accessToken;
}
