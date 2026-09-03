'use client';

import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { getRetryDelay, MAX_AUTO_RETRIES } from './api/retry';
import { isAuthFailure } from './api-client';

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (isAuthFailure(error)) return false;
  return failureCount < MAX_AUTO_RETRIES;
}

function handleAuthQueryError(error: unknown): void {
  if (!isAuthFailure(error)) return;
  if (typeof window === 'undefined') return;
  void import('./session-manager').then(({ sessionManager }) => {
    if (!sessionManager.isExpired()) {
      sessionManager.forceExpired({ reason: 'query_auth_failure' });
    }
  });
}

export function makeQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => handleAuthQueryError(error),
    }),
    mutationCache: new MutationCache({
      onError: (error) => handleAuthQueryError(error),
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetryQuery,
        retryDelay: getRetryDelay,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      mutations: {
        // Never retry automatically. Mutations here are POST/PATCH/DELETE —
        // a request that timed out or lost its response may well have been
        // applied server-side, so a blind retry can create a duplicate record
        // or re-run a publish. Transient 502/503/504s on *idempotent* GETs are
        // still retried in the transport layer (isRetryableMethod); anything
        // that changes state surfaces the error and lets the operator decide.
        retry: false,
        retryDelay: getRetryDelay,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
  if (typeof window === 'undefined') {
    return makeQueryClient();
  }
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}
