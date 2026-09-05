import { QueryClient, type QueryKey } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { isApiClientError } from './errors';
import { kv } from '@/core/storage/mmkv';
import { env } from '@/core/config/env';

/**
 * Query keys whose data is safe and useful to keep across launches. Only
 * public catalogue data: nothing user-scoped (orders, addresses, cart) is
 * written to disk, so the MMKV file never holds personal data at rest.
 */
const PERSISTED_ROOTS = new Set(['home', 'categories', 'products', 'product', 'collections', 'brands', 'discovery', 'settings']);

export const STALE = {
  none: 0,
  short: 30_000,
  minute: 60_000,
  medium: 5 * 60_000,
  long: 60 * 60_000,
  day: 24 * 60 * 60_000,
} as const;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE.minute,
        gcTime: STALE.day,
        // The API client already retries idempotent GETs at the transport
        // level; here we only retry on genuine server errors once.
        retry: (failureCount, error) => {
          if (isApiClientError(error)) {
            if (error.isUnauthorized || error.isForbidden || error.isNotFound || error.status === 400) return false;
            if (error.isRateLimited) return false;
          }
          return failureCount < 1;
        },
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        networkMode: 'offlineFirst',
      },
      mutations: {
        retry: false,
        // Fail fast while offline (a clear toast) instead of silently queuing
        // a cart write to fire whenever the network returns.
        networkMode: 'always',
      },
    },
  });
}

export const queryClient = createQueryClient();

export const queryPersister = createAsyncStoragePersister({
  key: `kj.query-cache.v1.${env.appEnv}`,
  storage: {
    getItem: async (key) => kv.getString(key) ?? null,
    setItem: async (key, value) => kv.setString(key, value),
    removeItem: async (key) => kv.remove(key),
  },
  throttleTime: 1_000,
});

export function shouldPersistQuery(queryKey: QueryKey): boolean {
  const root = queryKey[0];
  return typeof root === 'string' && PERSISTED_ROOTS.has(root);
}

/** Cache buster: bump when persisted shapes change incompatibly. */
export const PERSIST_BUSTER = 'v1';
