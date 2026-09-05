import * as SecureStore from 'expo-secure-store';
import type { AuthUser } from '@repo/types';

/**
 * The only place tokens are persisted. Keychain (iOS) / Keystore-backed
 * EncryptedSharedPreferences (Android), device-only (never synced to iCloud).
 * Nothing here ever goes to MMKV/AsyncStorage.
 */
const KEYS = {
  refresh: 'kj.session.refresh',
  access: 'kj.session.access',
  expiresAt: 'kj.session.expiresAt',
  user: 'kj.session.user',
} as const;

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export interface StoredSession {
  refreshToken: string;
  accessToken: string | null;
  /** epoch ms */
  accessExpiresAt: number | null;
  user: AuthUser | null;
}

async function get(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key, OPTIONS);
  } catch {
    return null;
  }
}

async function set(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value, OPTIONS);
}

async function del(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key, OPTIONS);
  } catch {
    /* already gone */
  }
}

export const tokenStore = {
  async load(): Promise<StoredSession | null> {
    const refreshToken = await get(KEYS.refresh);
    if (!refreshToken) return null;
    const [accessToken, expiresAt, userRaw] = await Promise.all([get(KEYS.access), get(KEYS.expiresAt), get(KEYS.user)]);
    let user: AuthUser | null = null;
    try {
      user = userRaw ? (JSON.parse(userRaw) as AuthUser) : null;
    } catch {
      user = null;
    }
    const parsedExpiry = expiresAt ? Number(expiresAt) : NaN;
    return {
      refreshToken,
      accessToken,
      accessExpiresAt: Number.isFinite(parsedExpiry) ? parsedExpiry : null,
      user,
    };
  },

  /**
   * Write order matters: the refresh token is the session, so it is committed
   * first; if the process dies mid-write we keep a usable session rather than
   * a dangling access token.
   */
  async save(session: { refreshToken: string; accessToken: string; expiresInSeconds: number; user?: AuthUser | null }) {
    await set(KEYS.refresh, session.refreshToken);
    await set(KEYS.access, session.accessToken);
    await set(KEYS.expiresAt, String(Date.now() + session.expiresInSeconds * 1000));
    if (session.user) await set(KEYS.user, JSON.stringify(session.user));
  },

  async saveUser(user: AuthUser) {
    await set(KEYS.user, JSON.stringify(user));
  },

  async clear() {
    await Promise.all(Object.values(KEYS).map(del));
  },
};
