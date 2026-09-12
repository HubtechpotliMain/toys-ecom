'use server';

import { setAuthTokens, clearAuthTokens, getRefreshToken } from '@/lib/auth-server';
import { apiFetch } from '@/lib/api-client';
import type { AuthTokens } from '@repo/types';

export async function sendOtpAction(phone: string) {
  try {
    const res = await apiFetch<{ success: boolean; requestId?: string; error?: { code?: string; message: string } }>('/auth/otp/send', {
      method: 'POST',
      body: { identifier: phone, type: 'phone' },
    });
    return { success: true as const, requestId: (res.data as any)?.requestId ?? '' };
  } catch (err: unknown) {
    const anyErr = err as { response?: { data?: { code?: string; message: string } } };
    const data = anyErr?.response?.data;
    const code = data?.code;
    const message =
      code === 'PHONE_INVALID' ? 'Please enter a valid mobile number' :
      code === 'OTP_RATE_LIMITED' ? `Too many requests. ${data?.message ?? 'Please try again later.'}` :
      data?.message || 'Unable to send OTP. Please try again.';
    return { success: false as const, error: message, code: code ?? 'OTP_SEND_FAILED' };
  }
}

export async function verifyLoginOtpAction(phone: string, code: string) {
  try {
    const res = await apiFetch<{
      success: boolean;
      user?: Record<string, unknown>;
      tokens?: AuthTokens;
      refreshTtlMs?: number;
    }>('/auth/otp/verify-login', {
      method: 'POST',
      body: { identifier: phone, type: 'phone', code },
    });

    if (res.data?.tokens) {
      await setAuthTokens(res.data.tokens, res.data?.refreshTtlMs);
    }

    return { success: true as const, user: res.data?.user, tokens: res.data?.tokens };
  } catch (err: unknown) {
    const anyErr = err as { response?: { data?: { code?: string; message: string } } };
    const data = anyErr?.response?.data;
    const code2 = data?.code;
    const message =
      code2 === 'OTP_EXPIRED' ? 'This code has expired. Please request a new one.' :
      code2 === 'OTP_INVALID' ? data?.message || 'Incorrect code. Please check and try again.' :
      code2 === 'OTP_ATTEMPTS_EXCEEDED' ? 'Too many attempts. Please request a new code.' :
      data?.message || 'Unable to verify OTP. Please try again.';
    return { success: false as const, error: message, code: code2 ?? 'OTP_VERIFY_FAILED' };
  }
}

export async function resendOtpAction(phone: string) {
  try {
    const res = await apiFetch<{ success: boolean; requestId?: string; error?: { code?: string; message: string } }>('/auth/otp/resend', {
      method: 'POST',
      body: { identifier: phone, type: 'phone' },
    });
    return { success: true as const, requestId: (res.data as any)?.requestId ?? '' };
  } catch (err: unknown) {
    const anyErr = err as { response?: { data?: { code?: string; message: string } } };
    const data = anyErr?.response?.data;
    const message =
      data?.code === 'PHONE_INVALID' ? 'Please enter a valid mobile number' :
      data?.code === 'OTP_RATE_LIMITED' ? `Please wait. ${data?.message ?? ''}`.trim() :
      data?.message || 'Unable to resend OTP. Please try again.';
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
