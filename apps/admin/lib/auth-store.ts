import { create } from 'zustand';

const ACCESS_TOKEN_STORAGE_KEY = 'admin_access_token';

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
  const mem = useAdminAuthStore.getState().accessToken;
  if (mem) return mem;
  if (typeof window !== 'undefined') {
    return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  }
  return null;
}
