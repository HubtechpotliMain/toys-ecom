'use client';

import {
  useQuery,
  type QueryKey,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';
import { getRetryDelay, MAX_AUTO_RETRIES } from '../api/retry';
import { unwrapApiData } from '../api/safe-result';
import { shouldRetryQuery } from '../query-client';
import { isAuthFailure } from '../api-client';
import type { ApiResponse } from '@repo/types';

export const DEFAULT_STALE_TIME = 30_000;
export const DEFAULT_GC_TIME = 5 * 60_000;

type ApiQueryFn<TData> = (ctx: { signal: AbortSignal }) => Promise<TData>;

export interface UseApiOptions<TData, TSelected = TData>
  extends Omit<
    UseQueryOptions<TData, Error, TSelected, QueryKey>,
    'queryKey' | 'queryFn' | 'retry' | 'retryDelay' | 'staleTime' | 'gcTime'
  > {
  queryKey: QueryKey;
  queryFn: ApiQueryFn<TData>;
  staleTime?: number;
  gcTime?: number;
  maxRetries?: number;
}

/**
 * Standard TanStack Query wrapper for admin API calls.
 * - Automatic retries with 1s / 2s / 5s backoff (never retries auth failures)
 * - AbortController via query signal
 * - Sensible cache defaults
 */
export function useApi<TData, TSelected = TData>(
  options: UseApiOptions<TData, TSelected>,
): UseQueryResult<TSelected, Error> {
  const {
    queryKey,
    queryFn,
    staleTime = DEFAULT_STALE_TIME,
    gcTime = DEFAULT_GC_TIME,
    maxRetries = MAX_AUTO_RETRIES,
    ...rest
  } = options;

  return useQuery<TData, Error, TSelected>({
    queryKey,
    queryFn: ({ signal }) => queryFn({ signal }),
    staleTime,
    gcTime,
    retry: (failureCount, error) => {
      if (isAuthFailure(error)) return false;
      if (maxRetries !== MAX_AUTO_RETRIES) {
        return failureCount < maxRetries;
      }
      return shouldRetryQuery(failureCount, error);
    },
    retryDelay: getRetryDelay,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    ...rest,
  });
}

/** Convenience wrapper when queryFn returns ApiResponse<T>. */
export function useApiResponse<TData, TSelected = TData>(
  options: {
    queryKey: QueryKey;
    fetcher: (ctx: { signal: AbortSignal }) => Promise<ApiResponse<TData>>;
    select?: (data: TData) => TSelected;
    staleTime?: number;
    gcTime?: number;
    maxRetries?: number;
    enabled?: boolean;
  },
): UseQueryResult<TSelected, Error> {
  const { fetcher, select, ...rest } = options;

  return useApi<TData, TSelected>({
    ...rest,
    queryFn: async ({ signal }) => {
      const res = await fetcher({ signal });
      return unwrapApiData(res);
    },
    select,
  });
}
