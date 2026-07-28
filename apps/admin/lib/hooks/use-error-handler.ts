'use client';

import { useCallback } from 'react';
import { ApiError, getQueryErrorMessage } from '../api-client';
import { logApiRequest, createRequestId } from '../api/logger';

export interface HandledError {
  message: string;
  code: string;
  status: number;
  isNetwork: boolean;
  isAuth: boolean;
  isPermission: boolean;
  isServer: boolean;
}

export function parseError(error: unknown): HandledError {
  if (error instanceof ApiError) {
    return {
      message: getQueryErrorMessage(error),
      code: error.code,
      status: error.status,
      isNetwork: error.status === 0,
      isAuth: error.status === 401,
      isPermission: error.status === 403,
      isServer: error.status >= 500,
    };
  }

  const message = getQueryErrorMessage(error);
  return {
    message,
    code: 'UNKNOWN_ERROR',
    status: 0,
    isNetwork: /failed to fetch|network|cannot reach/i.test(message),
    isAuth: false,
    isPermission: false,
    isServer: false,
  };
}

/** Structured client-side error logging + normalized error shape for UI. */
export function useErrorHandler(scope: string) {
  const handleError = useCallback(
    (error: unknown, context?: { url?: string; method?: string }) => {
      const parsed = parseError(error);
      logApiRequest({
        url: context?.url ?? scope,
        method: context?.method ?? 'GET',
        durationMs: 0,
        requestId: createRequestId(),
        status: parsed.status || undefined,
        error: parsed.message,
        stack: error instanceof Error ? error.stack : undefined,
        level: parsed.isServer || parsed.isNetwork ? 'error' : 'warn',
      });
      return parsed;
    },
    [scope],
  );

  return { handleError, parseError };
}
