import * as SecureStore from 'expo-secure-store';

const KEY = 'kj.guest.id';

let cached: string | null = null;

function uuid(): string {
  // crypto.randomUUID is available in Hermes (RN ≥0.71); fall back defensively.
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Anonymous identity for the server-side guest cart/wishlist. Same
 * `guest_<uuid>` shape the web middleware mints, so the API treats both alike.
 * 122 bits of entropy makes it unguessable; it grants nothing beyond that
 * guest's own cart, and it is rotated after a merge so a later logout never
 * resurfaces another person's items.
 */
export const guestId = {
  async get(): Promise<string> {
    if (cached) return cached;
    let value: string | null = null;
    try {
      value = await SecureStore.getItemAsync(KEY);
    } catch {
      value = null;
    }
    if (!value || !/^guest_[0-9a-f-]{36}$/i.test(value)) {
      value = `guest_${uuid()}`;
      try {
        await SecureStore.setItemAsync(KEY, value);
      } catch {
        /* keep in memory only */
      }
    }
    cached = value;
    return value;
  },

  async rotate(): Promise<string> {
    cached = null;
    try {
      await SecureStore.deleteItemAsync(KEY);
    } catch {
      /* ignore */
    }
    return guestId.get();
  },

  peek(): string | null {
    return cached;
  },
};
