import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(8).max(128),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  phone: z.string().min(10).max(15).optional(),
});

export const loginSchema = z.object({
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().min(10).max(15).optional(),
  password: z.string().min(1),
  rememberMe: z.boolean().optional(),
});

export const otpSendSchema = z.object({
  identifier: z.string().min(5),
  type: z.enum(['email', 'phone']),
});

export const otpVerifySchema = z.object({
  identifier: z.string().min(5),
  code: z.string().length(6),
  type: z.enum(['email', 'phone']),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().min(10).max(15).optional(),
}).refine((data) => !!data.email || !!data.phone, {
  message: 'Enter email or phone',
  path: ['email'],
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type OtpSendInput = z.infer<typeof otpSendSchema>;
export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
}

export interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role?: string;
  permissions: string[];
}

/**
 * How a customer session's refresh token is delivered.
 *
 * `cookie`  — browser contract: HttpOnly refresh cookie + CSRF double-submit.
 * `bearer`  — native-app contract: JSON body only, no cookie is ever set, and a
 *             refresh presented through the cookie fallback is refused.
 *
 * Declared once at issuance with the `X-Auth-Transport` request header and
 * recorded on the session row. It can only *reduce* what the server hands out
 * (no cookie), so it never needs to be proven and is never a security input to
 * any guard.
 */
export const AUTH_TRANSPORTS = ['cookie', 'bearer'] as const;
export type AuthTransport = (typeof AUTH_TRANSPORTS)[number];
export const AUTH_TRANSPORT_HEADER = 'x-auth-transport';

/** Informational client attribution (orders.channel, analytics, session list). Never a security input. */
export const CLIENT_PLATFORMS = ['web', 'ios', 'android'] as const;
export type ClientPlatform = (typeof CLIENT_PLATFORMS)[number];
export const CLIENT_PLATFORM_HEADER = 'x-client-platform';
export const APP_VERSION_HEADER = 'x-app-version';
export const DEVICE_ID_HEADER = 'x-device-id';

export interface SessionSummary {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  deviceFingerprint: string | null;
  transport: AuthTransport;
  clientPlatform: ClientPlatform | null;
  appVersion: string | null;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  tokens: AuthTokens;
  refreshTtlMs: number;
  transport: AuthTransport;
}

export interface RefreshResponse extends AuthTokens {
  refreshTtlMs: number;
  transport: AuthTransport;
}
