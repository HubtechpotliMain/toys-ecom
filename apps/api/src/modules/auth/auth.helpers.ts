import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Resend } from 'resend';
import { generateOtp, generateSecureToken, hashToken } from '@repo/utils';
import { AppConfigService } from '../../config/config.service';
import {
  ADMIN_ACCESS_TOKEN_EXPIRES_IN,
  ADMIN_ACCESS_TOKEN_TTL_SECONDS,
  ADMIN_MFA_CHALLENGE_TTL_MS,
  DEFAULT_CUSTOMER_ROLE,
  MAX_OTP_ATTEMPTS,
  OTP_EXPIRY_MINUTES,
  QUEUE_NAMES,
} from '../../common/constants';
import { QueueService } from '../../queue/queue.module';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { renderBrandedEmail } from '../notifications/email-template';
import { sendViaResend } from '../notifications/resend-send';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  async issueUserTokens(user: { id: string; email: string | null; role: string; phone?: string }) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email ?? user.phone ?? user.id,
      role: user.role,
      phone: user.phone,
      type: 'user',
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.jwtAccessSecret,
      expiresIn: this.config.jwtAccessExpiresIn,
    });
    const refreshToken = generateSecureToken(48);
    return {
      accessToken,
      refreshToken,
      expiresIn: this.parseExpirySeconds(this.config.jwtAccessExpiresIn),
      refreshTokenHash: hashToken(refreshToken),
    };
  }

  /**
   * Mint a SHORT-LIVED admin access token.
   *
   * Was 8 hours, which meant a demoted or disabled administrator kept the
   * privileges encoded in their token — including the super-admin bypass — for
   * up to eight hours after the change. It is now 15 minutes, and carries
   * `sv` (security version) and `sid` (device session) so the guard can reject
   * a token the instant either becomes stale. The long-lived experience comes
   * from the session row, not from the token.
   */
  async issueAdminToken(admin: {
    id: string;
    email: string;
    role: string;
    securityVersion: number;
    sessionId?: string;
  }) {
    const payload: JwtPayload = {
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      type: 'admin',
      sv: admin.securityVersion,
      ...(admin.sessionId ? { sid: admin.sessionId } : {}),
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.jwtAdminSecret,
      expiresIn: ADMIN_ACCESS_TOKEN_EXPIRES_IN,
    });
    return { accessToken, expiresIn: ADMIN_ACCESS_TOKEN_TTL_SECONDS };
  }

  /**
   * Short-lived, single-purpose token issued after a correct password but
   * before the second factor.
   *
   * It is NOT an access token: `type` is `admin_mfa`, so `AdminAuthGuard`
   * rejects it on every protected route. It authorises exactly one thing —
   * completing (or enrolling in) 2FA for the admin it names.
   */
  async issueMfaChallengeToken(admin: {
    id: string;
    email: string;
    purpose: 'verify' | 'enrol';
  }) {
    return this.jwt.signAsync(
      { sub: admin.id, email: admin.email, type: 'admin_mfa', purpose: admin.purpose },
      {
        secret: this.config.jwtAdminSecret,
        expiresIn: Math.floor(ADMIN_MFA_CHALLENGE_TTL_MS / 1000),
      },
    );
  }

  async verifyMfaChallengeToken(
    token: string,
  ): Promise<{ sub: string; email: string; purpose: 'verify' | 'enrol' } | null> {
    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        email: string;
        type: string;
        purpose: 'verify' | 'enrol';
      }>(token, { secret: this.config.jwtAdminSecret });
      if (payload.type !== 'admin_mfa') return null;
      return { sub: payload.sub, email: payload.email, purpose: payload.purpose };
    } catch {
      return null;
    }
  }

  private parseExpirySeconds(exp: string): number {
    const match = exp.match(/^(\d+)([smhd])$/);
    if (!match) return 900;
    const n = parseInt(match[1]!, 10);
    const unit = match[2];
    const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
    return n * (multipliers[unit!] ?? 60);
  }
}

@Injectable()
export class EmailService {
  private resend: Resend | null = null;

  /** Whether a Resend client could be constructed (i.e. RESEND_API_KEY is set). */
  get providerConfigured(): boolean {
    return this.resend !== null;
  }

  constructor(
    private readonly config: AppConfigService,
    private readonly queue: QueueService,
  ) {
    if (config.resend.apiKey) {
      this.resend = new Resend(config.resend.apiKey);
    }
  }

  private async dispatch(name: string, data: Record<string, string>) {
    if (this.queue.enabled) {
      await this.queue.addJob(QUEUE_NAMES.EMAIL, name, data);
    } else {
      // Process directly in the background if Redis/BullMQ is not available
      this.processEmailJob(name, data).catch((err) => console.error('[Email fallback failed]', err));
    }
  }

  /**
   * Dispatch used only for the OTP send — the one email the customer is actively
   * blocked on (sign-in / checkout). Unlike `dispatch()`, this never silently drops
   * the send: if the queue is degraded (Redis circuit open, `addJob` returns null) it
   * falls back to sending synchronously, and any failure — Resend error, missing
   * RESEND_API_KEY in production — is thrown so the caller can tell the customer the
   * truth instead of reporting "OTP sent" when nothing was actually sent.
   */
  private async dispatchCritical(name: string, data: Record<string, string>) {
    // The provider check has to happen BEFORE the enqueue, not after it.
    // Previously a successful `addJob` returned early, so this guard was only
    // ever reachable on the no-queue fallback path — and production runs with
    // queues enabled. A missing RESEND_API_KEY therefore produced a queued job,
    // a cheerful "OTP sent successfully" to the customer, and a worker that
    // silently stub-logged the mail and dropped it.
    if (!this.resend && this.config.isProduction) {
      throw new Error("Email provider is not configured");
    }
    // Send inline rather than via the queue. This is the one email a customer is
    // actively blocked on, and it is the only way the caller can learn whether the
    // send actually succeeded — a queued job resolves long after the HTTP response.
    await this.processEmailJob(name, data, { requireProvider: true });
  }

  async sendOtpEmail(to: string, code: string) {
    await this.dispatchCritical('otp', { to, subject: 'Your Khilona Junction verification code', code });
  }

  async sendPasswordResetEmail(to: string, token: string) {
    // The API only exposes POST /auth/reset-password; the form lives on the
    // storefront at /reset-password?token=… (apps/web ResetPasswordForm).
    const resetUrl = `${this.config.webAppUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await this.dispatch('password-reset', { to, resetUrl, subject: 'Reset your Khilona Junction password' });
  }

  async sendVerificationEmail(to: string, token: string) {
    const verifyUrl = `${this.config.apiUrl}/v1/auth/verify-email?token=${token}`;
    await this.dispatch('verify-email', { to, verifyUrl, subject: 'Verify your email — Khilona Junction' });
  }

  async sendMagicLinkEmail(to: string, magicUrl: string) {
    await this.dispatch('magic-link', {
      to,
      subject: 'Your Khilona Junction sign-in link',
      magicUrl,
    });
  }

  async processEmailJob(name: string, data: Record<string, string>, opts?: { requireProvider?: boolean }) {
    if (!this.resend) {
      // Missing RESEND_API_KEY. Safe to stub-log in dev, but in production this means
      // OTP emails can never reach a real inbox — surface that loudly for the critical
      // (OTP) path instead of reporting false success to the customer.
      if (opts?.requireProvider && this.config.isProduction) {
        throw new Error('Email provider is not configured');
      }
      console.log(`[Email stub] ${name}:`, data);
      return;
    }
    const { to, subject, code, resetUrl, verifyUrl, ipAddress, magicUrl } = data as Record<
      string,
      string
    >;
    const webAppUrl = this.config.webAppUrl;
    let html = '';
    let finalSubject = subject ?? 'Khilona Junction';

    if (name === 'otp') {
      finalSubject = subject ?? 'Your Khilona Junction verification code';
      html = renderBrandedEmail({
        webAppUrl,
        preheader: `Your verification code is ${code}`,
        heading: 'Welcome to Khilona Junction 🎉',
        paragraphs: ['Use the verification code below to continue securely.'],
        code,
        footnote: `This code expires in ${OTP_EXPIRY_MINUTES} minutes. If you didn't request this code, you can safely ignore this email.`,
      });
    } else if (name === 'password-reset') {
      html = renderBrandedEmail({
        webAppUrl,
        preheader: 'Reset your Khilona Junction password',
        heading: 'Reset your password',
        paragraphs: ['We received a request to reset your Khilona Junction account password. Click below to choose a new one.'],
        cta: { label: 'Reset password', url: resetUrl ?? webAppUrl },
        footnote: "If you didn't request this, you can safely ignore this email — your password will remain unchanged.",
      });
    } else if (name === 'verify-email') {
      html = renderBrandedEmail({
        webAppUrl,
        preheader: 'Verify your email address',
        heading: 'Verify your email',
        paragraphs: ['Please confirm this is your email address to finish setting up your Khilona Junction account.'],
        cta: { label: 'Verify email', url: verifyUrl ?? webAppUrl },
      });
    } else if (name === 'magic-link') {
      html = renderBrandedEmail({
        webAppUrl,
        preheader: 'Your Khilona Junction sign-in link',
        heading: 'Sign in to Khilona Junction',
        paragraphs: ['Click below to sign in securely. This link expires in 15 minutes.'],
        cta: { label: 'Sign in', url: magicUrl ?? webAppUrl },
        footnote: "If you didn't request this, you can safely ignore this email.",
      });
    } else if (name === 'suspicious-login') {
      finalSubject = subject ?? 'New sign-in to your Khilona Junction account';
      html = renderBrandedEmail({
        webAppUrl,
        preheader: 'We noticed a new sign-in to your account',
        heading: 'New sign-in detected',
        paragraphs: [
          `We detected a sign-in to your account from a new device or location${ipAddress ? ` (${ipAddress})` : ''}.`,
        ],
        footnote: "If this wasn't you, change your password immediately.",
        cta: { label: 'Secure my account', url: `${webAppUrl}/account/security` },
      });
    }
    await sendViaResend(this.resend, {
      from: this.config.resend.fromAddress,
      to: to ?? '',
      subject: finalSubject,
      html,
    });
  }

  generateOtpCode() {
    return generateOtp(6);
  }

  getOtpExpiry() {
    return new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  }
}

export { DEFAULT_CUSTOMER_ROLE, MAX_OTP_ATTEMPTS };
export { SmsService } from './helpers/sms.service';
