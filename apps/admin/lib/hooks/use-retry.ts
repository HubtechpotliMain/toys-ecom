'use client';

import { useCallback, useRef, useState } from 'react';
import { getRetryDelay, MAX_AUTO_RETRIES } from '../api/retry';

export interface UseRetryOptions {
  maxRetries?: number;
  onRetry?: () => void | Promise<void>;
}

export interface UseRetryResult {
  retryCount: number;
  maxRetries: number;
  canAutoRetry: boolean;
  showManualRetry: boolean;
  nextDelayMs: number;
  retry: () => Promise<void>;
  reset: () => void;
}

/** Tracks manual + automatic retry attempts with exponential backoff delays. */
export function useRetry({ maxRetries = MAX_AUTO_RETRIES, onRetry }: UseRetryOptions = {}): UseRetryResult {
  const [retryCount, setRetryCount] = useState(0);
  const inFlight = useRef(false);

  const retry = useCallback(async () => {
    if (inFlight.current || !onRetry) return;
    inFlight.current = true;
    try {
      await onRetry();
      setRetryCount((c) => c + 1);
    } finally {
      inFlight.current = false;
    }
  }, [onRetry]);

  const reset = useCallback(() => setRetryCount(0), []);

  return {
    retryCount,
    maxRetries,
    canAutoRetry: retryCount < maxRetries,
    showManualRetry: retryCount >= maxRetries,
    nextDelayMs: getRetryDelay(retryCount),
    retry,
    reset,
  };
}
