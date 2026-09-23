'use server';

import { setAuthTokens, clearAuthTokens, getRefreshToken } from '@/lib/auth-server';
import { apiFetch } from '@/lib/api-client';
import type { AuthTokens } from '@repo/types';
import { cookies } from 'next/headers';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function sendOtpAction(phone: string) {
  try {
    const res = await apiFetch<{ requestId?: string }>('/auth/otp/send', {
      method: 'POST',
      body: { identifier: phone, type: 'phone' },
    });
    return { success: true as const, requestId: res.data?.requestId ?? '' };
  } catch (err: unknown) {
    const response = isRecord(err) ? err.response : undefined;
    const data = isRecord(response) ? response.data : undefined;
    const errCode = isRecord(data) ? data.code : undefined;
    const errMessage = isRecord(data) && typeof data.message === 'string' ? data.message : null;
    const message =
      errCode === 'PHONE_INVALID' ? 'Please enter a valid mobile number' :
      errCode === 'OTP_RATE_LIMITED' ? `Too many requests. ${errMessage ?? 'Please try again later.'}` :
      errMessage ?? 'Unable to send OTP. Please try again.';
    return { success: false as const, error: message, code: errCode ?? 'OTP_SEND_FAILED' };
  }
}

export async function verifyLoginOtpAction(phone: string, code: string) {
  try {
    const res = await apiFetch<{
      user?: Record<string, unknown>;
      tokens?: AuthTokens;
      refreshTtlMs?: number;
      kjAuth?: string;
    }>('/auth/otp/verify-login', {
      method: 'POST',
      body: { identifier: phone, type: 'phone', code },
    });

    if (res.data?.tokens) {
      await setAuthTokens(res.data.tokens, res.data?.refreshTtlMs);
    }

    // The API also sets a kj_auth hint cookie so the storefront can detect the
    // session without waiting for the next full-page navigation. Mirror that
    // hint here so the client hasSessionHint() returns true immediately after
    // OTP verification — no manual refresh required.
    if (res.data?.kjAuth) {
      const cookieStore = await cookies();
      cookieStore.set('kj_auth', res.data.kjAuth, {
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60, // 1 hour — long enough to survive the next couple of navigations
      });
    }

    return { success: true as const, user: res.data?.user, tokens: res.data?.tokens };
  } catch (err: unknown) {
    const response = isRecord(err) ? err.response : undefined;
    const data = isRecord(response) ? response.data : undefined;
    const errCode = isRecord(data) ? data.code : undefined;
    const errMessage = isRecord(data) && typeof data.message === 'string' ? data.message : null;
    const message =
      errCode === 'OTP_EXPIRED' ? 'This code has expired. Please request a new one.' :
      errCode === 'OTP_INVALID' ? errMessage ?? 'Incorrect code. Please check and try again.' :
      errCode === 'OTP_ATTEMPTS_EXCEEDED' ? 'Too many attempts. Please request a new code.' :
      errMessage ?? 'Unable to verify OTP. Please try again.';
    return { success: false as const, error: message, code: errCode ?? 'OTP_VERIFY_FAILED' };
  }
}

export async function resendOtpAction(phone: string) {
  try {
    const res = await apiFetch<{ requestId?: string }>('/auth/otp/resend', {
      method: 'POST',
      body: { identifier: phone, type: 'phone' },
    });
    return { success: true as const, requestId: res.data?.requestId ?? '' };
  } catch (err: unknown) {
    const response = isRecord(err) ? err.response : undefined;
    const data = isRecord(response) ? response.data : undefined;
    const errMessage = isRecord(data) && typeof data.message === 'string' ? data.message : null;
    const message =
      isRecord(data) && data.code === 'PHONE_INVALID' ? 'Please enter a valid mobile number' :
      isRecord(data) && data.code === 'OTP_RATE_LIMITED' ? `Please wait. ${errMessage ?? ''}`.trim() :
      errMessage ?? 'Unable to resend OTP. Please try again.';
    return { success: false as const, error: message };
  }
}

export async function logoutAction() {
  try {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: { refreshToken }
      });
    }
  } catch {
    // Ignore backend logout errors, just clear client cookies
  } finally {
    await clearAuthTokens();
  }
  return { success: true };
}

export async function verifyMagicLinkAction(email: string, token: string) {
  try {
    const res = await apiFetch<{
      success: boolean;
      user?: Record<string, unknown>;
      tokens?: AuthTokens;
      refreshTtlMs?: number;
    }>('/auth/magic-link/verify', {
      method: 'POST',
      body: { email, token },
    });

    if (res.data?.tokens) {
      await setAuthTokens(res.data.tokens, res.data?.refreshTtlMs);
    }

    return { success: true, user: res.data?.user };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Magic link expired or invalid';
    return { success: false, error: message };
  }
}
