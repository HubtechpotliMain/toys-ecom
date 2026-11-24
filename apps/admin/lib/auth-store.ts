import { create } from 'zustand';

/** Access tokens were once persisted under this key. They are now memory-only. */
const LEGACY_TOKEN_STORAGE_KEY = 'admin_access_token';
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

/**
 * The access token, from memory only.
 *
 * It is never read from (or written to) localStorage: a token there is exposed
 * to every script on the page and outlives the tab. After a reload or in a new
 * tab this returns null until the session is restored from the HttpOnly cookie
 * (see `acquireAccessToken`).
 */
export function getAdminAccessToken(): string | null {
  return useAdminAuthStore.getState().accessToken;
}

/** Hydrate cached permissions before first paint of the sidebar. The token is not persisted. */
export function hydrateAdminAuthStore(): void {
  if (typeof window === 'undefined') return;
  try {
    // Remove a token an earlier build left behind.
    window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing to remove.
  }
  const profile = readCachedProfile();
  // Keep a token this tab already holds (set by sign-in before hydration ran).
  useAdminAuthStore.setState({ profile, profileHydrated: true });
}
