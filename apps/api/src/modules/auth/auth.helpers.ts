import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Resend } from 'resend';
import { generateOtp, generateSecureToken, hashToken } from '@repo/utils';
import { AppConfigService } from '../../config/config.service';
import { DEFAULT_CUSTOMER_ROLE, MAX_OTP_ATTEMPTS, OTP_EXPIRY_MINUTES, QUEUE_NAMES } from '../../common/constants';
import { QueueService } from '../../queue/queue.module';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  async issueUserTokens(user: { id: string; email: string; role: string }) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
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

  async issueAdminToken(admin: { id: string; email: string; role: string }) {
    const payload: JwtPayload = {
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      type: 'admin',
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.jwtAdminSecret,
      expiresIn: '8h',
    });
    return { accessToken, expiresIn: 8 * 3600 };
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

  async sendOtpEmail(to: string, code: string) {
    await this.dispatch('otp', { to, subject: 'Your verification code', code });
  }

  async sendPasswordResetEmail(to: string, token: string) {
    const resetUrl = `${this.config.apiUrl}/v1/auth/reset-password?token=${token}`;
    await this.dispatch('password-reset', { to, resetUrl });
  }

  async sendVerificationEmail(to: string, token: string) {
    const verifyUrl = `${this.config.apiUrl}/v1/auth/verify-email?token=${token}`;
    await this.dispatch('verify-email', { to, verifyUrl });
  }

  async sendMagicLinkEmail(to: string, magicUrl: string) {
    await this.dispatch('magic-link', {
      to,
      subject: 'Your sign-in link',
      magicUrl,
    });
  }

  async processEmailJob(name: string, data: Record<string, string>) {
    if (!this.resend) {
      console.log(`[Email stub] ${name}:`, data);
      return;
    }
    const { to, subject, code, resetUrl, verifyUrl, ipAddress, magicUrl } = data as Record<
      string,
      string
    >;
    let html = '';
    if (name === 'otp') {
      html = `<p>Your verification code is: <strong>${code}</strong></p>`;
    } else if (name === 'password-reset') {
      html = `<p>Reset your password: <a href="${resetUrl}">${resetUrl}</a></p>`;
    } else if (name === 'verify-email') {
      html = `<p>Verify your email: <a href="${verifyUrl}">${verifyUrl}</a></p>`;
    } else if (name === 'magic-link') {
      html = `<p>Sign in with this link (expires in 15 minutes): <a href="${magicUrl}">${magicUrl}</a></p>`;
    } else if (name === 'suspicious-login') {
      html = `<p>We detected a sign-in to your account from a new device or location${ipAddress ? ` (${ipAddress})` : ''}. If this wasn't you, change your password immediately.</p>`;
    }
    await this.resend.emails.send({
      from: this.config.resend.fromEmail,
      to: to ?? '',
      subject: subject ?? 'Toy E-Commerce',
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
