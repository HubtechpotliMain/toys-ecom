import { create } from 'zustand';

const ACCESS_TOKEN_STORAGE_KEY = 'admin_access_token';
const ADMIN_PROFILE_STORAGE_KEY = 'admin_profile_cache';

export interface CachedAdminProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role?: string;
  permissions: string[];
}

interface AdminAuthState {
  accessToken: string | null;
  /** Last-known profile so sidebar never blanks while /auth/me loads */
  profile: CachedAdminProfile | null;
  profileHydrated: boolean;
  setAccessToken: (token: string | null) => void;
  setProfile: (profile: CachedAdminProfile | null) => void;
  clear: () => void;
}

function readCachedProfile(): CachedAdminProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ADMIN_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedAdminProfile;
    if (!parsed || !Array.isArray(parsed.permissions)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: CachedAdminProfile | null): void {
  if (typeof window === 'undefined') return;
  if (!profile) {
    window.localStorage.removeItem(ADMIN_PROFILE_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(ADMIN_PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

export const useAdminAuthStore = create<AdminAuthState>((set) => ({
  accessToken: null,
  profile: null,
  profileHydrated: false,
  setAccessToken: (token) => set({ accessToken: token }),
  setProfile: (profile) => {
    writeCachedProfile(profile);
    set({ profile, profileHydrated: true });
  },
  clear: () => {
    writeCachedProfile(null);
    set({ accessToken: null, profile: null, profileHydrated: true });
  },
}));

export function getAdminAccessToken(): string | null {
  const mem = useAdminAuthStore.getState().accessToken;
  if (mem) return mem;
  if (typeof window !== 'undefined') {
    return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  }
  return null;
}

/** Hydrate token + cached permissions before first paint of sidebar. */
export function hydrateAdminAuthStore(): void {
  if (typeof window === 'undefined') return;
  const token = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  const profile = readCachedProfile();
  useAdminAuthStore.setState({
    accessToken: token,
    profile,
    profileHydrated: true,
  });
}
