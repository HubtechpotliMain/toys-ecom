import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { AppConfigService } from '../../config/config.service';
import { renderBrandedEmail } from '../notifications/email-template';
import { sendViaResend } from '../notifications/resend-send';
import { maskIp } from './admin-device.util';

export interface SecurityMailContext {
  ipAddress?: string;
  deviceLabel?: string;
  at?: Date;
}

/**
 * Security notifications for admin accounts, via the project's existing Resend
 * integration.
 *
 * Two rules govern everything here:
 *
 *  1. **No secrets, ever.** No password, TOTP secret, recovery code, access or
 *     refresh token, or API key appears in any message. The only tokens that
 *     leave this service are single-use invitation/reset links, which are the
 *     whole point of the email and are stored only as hashes server-side.
 *
 *  2. **Delivery never gates the security action.** Every send is awaited
 *     inside a try/catch and a failure is logged, not thrown. A password change
 *     that succeeded must not be rolled back because SMTP was down — the
 *     account would then be in a state the user cannot predict. The audit
 *     record is the durable trail; the email is a courtesy.
 */
@Injectable()
export class AdminSecurityMailService {
  private readonly logger = new Logger(AdminSecurityMailService.name);
  private readonly resend: Resend | null;

  constructor(private readonly config: AppConfigService) {
    this.resend = config.resend.apiKey ? new Resend(config.resend.apiKey) : null;
  }

  private async send(to: string, subject: string, html: string): Promise<void> {
    if (!this.resend) {
      // Local development without RESEND_API_KEY. Log the fact, never the body —
      // invitation and reset links are credentials.
      this.logger.warn(`[email stub] "${subject}" → ${to} (RESEND_API_KEY not configured)`);
      return;
    }
    try {
      await sendViaResend(this.resend, {
        from: this.config.resend.fromAddress,
        to,
        subject,
        html,
      });
    } catch (err) {
      this.logger.error(
        `Security email "${subject}" to ${to} failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private context(ctx: SecurityMailContext = {}): string[] {
    const parts: string[] = [];
    const when = ctx.at ?? new Date();
    parts.push(
      `When: ${when.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST`,
    );
    if (ctx.deviceLabel) parts.push(`Device: ${ctx.deviceLabel}`);
    if (ctx.ipAddress) parts.push(`IP: ${maskIp(ctx.ipAddress)}`);
    return parts;
  }

  private get webAppUrl() {
    return this.config.webAppUrl;
  }

  private securityPageUrl() {
    return `${this.config.adminAppUrl}/settings/security`;
  }

  // ─── Invitation ────────────────────────────────────────────────────────────

  async sendInvitation(opts: {
    to: string;
    firstName: string;
    roleName: string;
    invitedByName: string;
    acceptUrl: string;
    expiresInHours: number;
  }): Promise<void> {
    await this.send(
      opts.to,
      'You have been invited to the Khilona Junction admin panel',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'Set up your Khilona Junction administrator account',
        heading: `Welcome, ${opts.firstName}`,
        paragraphs: [
          `${opts.invitedByName} has invited you to the Khilona Junction admin panel as ${opts.roleName}.`,
          'Use the button below to choose your password. You will then be asked to set up two-factor authentication, which is required for every administrator.',
        ],
        cta: { label: 'Set up my account', url: opts.acceptUrl },
        footnote: `This link can be used once and expires in ${opts.expiresInHours} hours. If you were not expecting this invitation, ignore this email and let the sender know.`,
      }),
    );
  }

  // ─── Password ──────────────────────────────────────────────────────────────

  async sendPasswordReset(opts: {
    to: string;
    resetUrl: string;
    expiresInMinutes: number;
    forcedBy?: string;
  }): Promise<void> {
    await this.send(
      opts.to,
      'Reset your Khilona Junction admin password',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'Reset your admin password',
        heading: 'Reset your password',
        paragraphs: [
          opts.forcedBy
            ? `${opts.forcedBy} has reset the password on your administrator account. Choose a new one using the link below.`
            : 'We received a request to reset the password on your Khilona Junction administrator account.',
          'Signing in afterwards will still require your authenticator app.',
        ],
        cta: { label: 'Choose a new password', url: opts.resetUrl },
        footnote: `This link can be used once and expires in ${opts.expiresInMinutes} minutes. If you did not request it, no change has been made — but tell your Super Admin, because someone knows your email address.`,
      }),
    );
  }

  async sendPasswordChanged(to: string, ctx: SecurityMailContext = {}): Promise<void> {
    await this.send(
      to,
      'Your Khilona Junction admin password was changed',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'Your admin password was changed',
        heading: 'Password changed',
        paragraphs: [
          'The password on your Khilona Junction administrator account was just changed.',
          ...this.context(ctx),
          'All other signed-in devices have been signed out.',
        ],
        cta: { label: 'Review account security', url: this.securityPageUrl() },
        footnote: 'If this was not you, contact your Super Admin immediately.',
      }),
    );
  }

  // ─── Two-factor ────────────────────────────────────────────────────────────

  async sendTwoFactorEnabled(to: string, ctx: SecurityMailContext = {}): Promise<void> {
    await this.send(
      to,
      'Two-factor authentication enabled',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'Two-factor authentication is now active on your admin account',
        heading: 'Two-factor authentication enabled',
        paragraphs: [
          'Your authenticator app is now set up and will be required every time you sign in.',
          ...this.context(ctx),
          'Keep your recovery codes somewhere safe — they are the only way back in if you lose the device.',
        ],
        cta: { label: 'Review account security', url: this.securityPageUrl() },
        footnote: 'If this was not you, contact your Super Admin immediately.',
      }),
    );
  }

  async sendTwoFactorReset(opts: {
    to: string;
    resetBy: string;
    ctx?: SecurityMailContext;
  }): Promise<void> {
    await this.send(
      opts.to,
      'Two-factor authentication was reset on your admin account',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'Your two-factor authentication was reset',
        heading: 'Two-factor authentication reset',
        paragraphs: [
          `${opts.resetBy} has reset two-factor authentication on your Khilona Junction administrator account.`,
          ...this.context(opts.ctx),
          'Your existing authenticator entry and recovery codes no longer work, and all your sessions have been signed out. You will be asked to set up a new authenticator the next time you sign in.',
        ],
        cta: { label: 'Sign in', url: `${this.config.adminAppUrl}/login` },
        footnote: 'If you did not expect this, contact your Super Admin immediately.',
      }),
    );
  }

  async sendRecoveryCodesRegenerated(to: string, ctx: SecurityMailContext = {}): Promise<void> {
    await this.send(
      to,
      'Your recovery codes were regenerated',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'New recovery codes were generated for your admin account',
        heading: 'Recovery codes regenerated',
        paragraphs: [
          'A new set of two-factor recovery codes was generated for your account. Your previous codes no longer work.',
          ...this.context(ctx),
        ],
        cta: { label: 'Review account security', url: this.securityPageUrl() },
        footnote: 'If this was not you, contact your Super Admin immediately.',
      }),
    );
  }

  async sendRecoveryCodeUsed(to: string, remaining: number, ctx: SecurityMailContext = {}) {
    await this.send(
      to,
      'A recovery code was used to sign in',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'A two-factor recovery code was used on your account',
        heading: 'Recovery code used',
        paragraphs: [
          'Someone signed in to your administrator account using a two-factor recovery code instead of your authenticator app.',
          ...this.context(ctx),
          `${remaining} recovery ${remaining === 1 ? 'code remains' : 'codes remain'}. Set up your authenticator again and regenerate your codes.`,
        ],
        cta: { label: 'Review account security', url: this.securityPageUrl() },
        footnote: 'If this was not you, contact your Super Admin immediately.',
      }),
    );
  }

  // ─── Sessions and account state ────────────────────────────────────────────

  async sendNewDeviceSignIn(to: string, ctx: SecurityMailContext): Promise<void> {
    await this.send(
      to,
      'New sign-in to your Khilona Junction admin account',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: 'A new device signed in to your admin account',
        heading: 'New sign-in detected',
        paragraphs: [
          'Your administrator account was signed in to from a device we have not seen before.',
          ...this.context(ctx),
        ],
        cta: { label: 'Review active sessions', url: this.securityPageUrl() },
        footnote:
          'If this was not you, sign out the session from the security page, change your password, and tell your Super Admin.',
      }),
    );
  }

  async sendAccountStatusChanged(opts: {
    to: string;
    status: string;
    changedBy: string;
  }): Promise<void> {
    const enabled = opts.status === 'active';
    await this.send(
      opts.to,
      enabled
        ? 'Your Khilona Junction admin account was re-enabled'
        : 'Your Khilona Junction admin account was disabled',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: `Your admin account is now ${opts.status}`,
        heading: enabled ? 'Account re-enabled' : 'Account disabled',
        paragraphs: [
          `${opts.changedBy} has set your administrator account to "${opts.status}".`,
          enabled
            ? 'You can sign in again with your password and authenticator app.'
            : 'All of your sessions have been signed out and you can no longer access the admin panel.',
        ],
        ...(enabled ? { cta: { label: 'Sign in', url: `${this.config.adminAppUrl}/login` } } : {}),
      }),
    );
  }

  async sendRoleChanged(opts: { to: string; roleName: string; changedBy: string }): Promise<void> {
    await this.send(
      opts.to,
      'Your admin role has changed',
      renderBrandedEmail({
        webAppUrl: this.webAppUrl,
        preheader: `Your admin role is now ${opts.roleName}`,
        heading: 'Role changed',
        paragraphs: [
          `${opts.changedBy} has changed your administrator role to "${opts.roleName}".`,
          'Your permissions have been updated immediately. You may notice different sections available in the admin panel.',
        ],
      }),
    );
  }
}
