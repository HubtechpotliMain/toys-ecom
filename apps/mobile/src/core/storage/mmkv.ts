import { createMMKV } from 'react-native-mmkv';

/**
 * Fast, app-private key/value store for NON-secret data: the persisted query
 * cache, last pincode, UI preferences, recent searches. Tokens never go here
 * (see core/auth/token-store.ts).
 */
export const storage = createMMKV({ id: 'khilona-junction' });

export const kv = {
  getString(key: string): string | undefined {
    try {
      return storage.getString(key);
    } catch {
      return undefined;
    }
  },
  setString(key: string, value: string) {
    try {
      storage.set(key, value);
    } catch {
      /* storage unavailable — treat as ephemeral */
    }
  },
  getJson<T>(key: string): T | undefined {
    const raw = kv.getString(key);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  },
  setJson(key: string, value: unknown) {
    kv.setString(key, JSON.stringify(value));
  },
  remove(key: string) {
    try {
      storage.remove(key);
    } catch {
      /* ignore */
    }
  },
  clearAll() {
    try {
      storage.clearAll();
    } catch {
      /* ignore */
    }
  },
};
