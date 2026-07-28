'use client';

import { useCallback, useEffect, useRef } from 'react';
import { safeApiCall, type SafeResult } from '../api/safe-result';
import type { ApiResponse } from '@repo/types';

export interface UseSafeFetchOptions {
  /** Abort in-flight request when deps change or component unmounts */
  enabled?: boolean;
}

/**
 * Imperative safe fetch with AbortController lifecycle management.
 * Use for one-off fetches; prefer useApi for declarative data loading.
 */
export function useSafeFetch<T>(options: UseSafeFetchOptions = {}) {
  const controllerRef = useRef<AbortController | null>(null);

  const abort = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  useEffect(() => {
    if (options.enabled === false) return;
    return () => abort();
  }, [abort, options.enabled]);

  const fetchSafe = useCallback(
    async (fn: (signal: AbortSignal) => Promise<ApiResponse<T>>): Promise<SafeResult<T>> => {
      abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      const result = await safeApiCall(() => fn(controller.signal));

      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }

      return result;
    },
    [abort],
  );

  return { fetchSafe, abort };
}
