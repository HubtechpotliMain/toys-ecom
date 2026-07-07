import { create } from 'zustand';

interface AdminAuthState {
  accessToken: string | null;
  setAccessToken: (token: string | null) => void;
  clear: () => void;
}

export const useAdminAuthStore = create<AdminAuthState>((set) => ({
  accessToken: null,
  setAccessToken: (token) => set({ accessToken: token }),
  clear: () => set({ accessToken: null }),
}));

export function getAdminAccessToken(): string | null {
  return useAdminAuthStore.getState().accessToken;
}
