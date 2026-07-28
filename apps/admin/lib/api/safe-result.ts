import type { ApiResponse } from '@repo/types';
import { ApiError, getQueryErrorMessage } from '../api-client';

export type SafeResult<T> =
  | { success: true; data: T; error: null; message?: string }
  | { success: false; data: null; error: string; message?: string };

export async function safeApiCall<T>(fn: () => Promise<ApiResponse<T>>): Promise<SafeResult<T>> {
  try {
    const res = await fn();
    if (!res.success || res.data === null || res.data === undefined) {
      return {
        success: false,
        data: null,
        error: res.error?.message ?? 'Request failed',
        message: res.error?.message,
      };
    }
    return { success: true, data: res.data, error: null };
  } catch (err) {
    const message = getQueryErrorMessage(err);
    return { success: false, data: null, error: message, message };
  }
}

export function unwrapApiData<T>(res: ApiResponse<T>): T {
  if (!res.success || res.data === null || res.data === undefined) {
    throw new ApiError(
      res.error?.message ?? 'Request failed',
      res.error?.code ?? 'UNKNOWN_ERROR',
      500,
      res.error?.details,
    );
  }
  return res.data;
}
