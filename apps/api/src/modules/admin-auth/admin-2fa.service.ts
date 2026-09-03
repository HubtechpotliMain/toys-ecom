import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { compareSync } from 'bcryptjs';
import { toDataURL } from 'qrcode';
import { ADMIN_STATUS, ADMIN_TWO_FACTOR_STATUS } from '@repo/database';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminTotpService } from './admin-totp.service';
import { AdminSecurityMailService } from './admin-security-mail.service';
import { AdminSessionService, SESSION_REVOKE_REASONS } from './admin-session.service';
import { AdminAuthService, type RequestMeta } from './admin-auth.service';
import { TokenService } from '../auth/auth.helpers';
import { AuditService, type AuditActor } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES, AUDIT_OUTCOME } from '../audit/audit.events';
import { parseClient } from './admin-device.util';

/**
 * Two-factor enrolment, verification and reset.
 *
 * Enrolment is mandatory and unskippable: `login()` hands back an `enrol`
 * challenge instead of a session whenever `two_factor_status` is not
 * `enabled`, and the only route from that challenge to an authenticated
 * session runs through `completeEnrolment`, which requires a valid code from
 * the authenticator being registered. There is no "remind me later".
 */
@Injectable()
export class AdminTwoFactorService {
  constructor(
    private readonly repo: AdminAuthRepository,
    private readonly totp: AdminTotpService,
    private readonly tokens: TokenService,
    private readonly mail: AdminSecurityMailService,
    private readonly sessions: AdminSessionService,
    private readonly auth: AdminAuthService,
    private readonly audit: AuditService,
  ) {}

  private actor(meta: RequestMeta, admin: { id: string; email: string }, role?: string): AuditActor {
    return {
      adminUserId: admin.id,
      email: admin.email,
      role,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    };
  }

  // ─── Enrolment during sign-in ──────────────────────────────────────────────

  /**
   * Start enrolment: generate a secret, persist it ENCRYPTED but still marked
   * `required`, and return it once for the QR code.
   *
   * Persisting before verification is what lets the user reload the setup page
   * or retry a mistyped code without losing the authenticator entry they just
   * scanned. It is safe because the account is not considered protected until
   * `two_factor_status` flips to `enabled`, which only a verified code does.
   */
  async beginEnrolment(mfaToken: string) {
    const challenge = await this.tokens.verifyMfaChallengeToken(mfaToken);
    if (!challenge || challenge.purpose !== 'enrol') {
      throw new UnauthorizedException('Setup session expired — sign in again.');
    }

    const [admin] = await this.repo.findById(challenge.sub);
    if (!admin || admin.status === ADMIN_STATUS.DISABLED) {
      throw new UnauthorizedException('Account is not available.');
    }
    if (admin.twoFactorStatus === ADMIN_TWO_FACTOR_STATUS.ENABLED) {
      // Re-enrolling an already-protected account through the login path would
      // let anyone holding just the password swap the second factor out.
      throw new BadRequestException('Two-factor authentication is already set up for this account.');
    }

    const enrolment = this.totp.createEnrolment(admin.email);
    await this.repo.updateAdmin(admin.id, {
      totpSecret: enrolment.encryptedSecret,
      twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.REQUIRED,
    });

    return {
      secret: enrolment.secret,
      otpauthUri: enrolment.uri,
      // Rendered server-side as a self-contained data URI so the QR never
      // travels to a third-party chart service — the payload is a shared secret.
      qrDataUri: await this.renderQr(enrolment.uri),
      issuer: 'Khilona Junction Admin',
      account: admin.email,
    };
  }

  private async renderQr(uri: string): Promise<string | null> {
    try {
      return await toDataURL(uri, {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 240,
        color: { dark: '#111827', light: '#ffffff' },
      });
    } catch {
      // The secret is also shown as text for manual entry, so a QR failure
      // degrades the experience rather than blocking enrolment.
      return null;
    }
  }

  /**
   * Finish enrolment with a code from the new authenticator, then sign in.
   * Recovery codes are returned here and NOWHERE else — this is their only
   * appearance in plaintext anywhere in the system.
   */
  async completeEnrolment(mfaToken: string, code: string, meta: RequestMeta) {
    const challenge = await this.tokens.verifyMfaChallengeToken(mfaToken);
    if (!challenge || challenge.purpose !== 'enrol') {
      throw new UnauthorizedException('Setup session expired — sign in again.');
    }

    const [admin] = await this.repo.findById(challenge.sub);
    if (!admin) throw new UnauthorizedException('Account is not available.');
    if (!admin.totpSecret) {
      throw new BadRequestException('Start two-factor setup before verifying a code.');
    }
    if (admin.twoFactorStatus === ADMIN_TWO_FACTOR_STATUS.ENABLED) {
      throw new BadRequestException('Two-factor authentication is already set up.');
    }
    if (!this.totp.verifyCode(admin.totpSecret, code)) {
      this.audit.recordSafe(this.actor(meta, admin), {
        action: AUDIT_ACTIONS.ADMIN_2FA_VERIFICATION_FAILED,
        entityType: 'admin_user',
        entityId: admin.id,
        module: AUDIT_MODULES.AUTH,
        outcome: AUDIT_OUTCOME.DENIED,
        reason: 'enrolment_code_invalid',
      });
      throw new UnauthorizedException(
        'That code is not valid. Check your authenticator app and try again.',
      );
    }

    const recoveryCodes = await this.totp.issueRecoveryCodes(admin.id);
    const [updated] = await this.repo.updateAdmin(admin.id, {
      twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.ENABLED,
      totpEnrolledAt: new Date(),
      // An invited account becomes fully active only once 2FA is live.
      status: admin.status === ADMIN_STATUS.INVITED ? ADMIN_STATUS.ACTIVE : admin.status,
      isActive: true,
    });

    this.audit.recordSafe(this.actor(meta, admin), {
      action: AUDIT_ACTIONS.ADMIN_2FA_ENABLED,
      entityType: 'admin_user',
      entityId: admin.id,
      module: AUDIT_MODULES.AUTH,
      newValues: { twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.ENABLED },
    });
    void this.mail.sendTwoFactorEnabled(admin.email, {
      ipAddress: meta.ip,
      deviceLabel: parseClient(meta.userAgent).deviceLabel,
    });

    const signIn = await this.auth.completeSignIn(updated ?? admin, meta, 'enrolment');
    return { ...signIn, recoveryCodes };
  }

  // ─── Authenticated management ──────────────────────────────────────────────

  async status(adminId: string) {
    const [admin] = await this.repo.findById(adminId);
    if (!admin) throw new UnauthorizedException('Admin not found');
    return {
      twoFactorStatus: admin.twoFactorStatus,
      enrolledAt: admin.totpEnrolledAt,
      recoveryCodesRemaining: await this.totp.countRemainingRecoveryCodes(adminId),
    };
  }

  /**
   * Issue a new set of recovery codes, invalidating the old ones.
   *
   * Requires the current password AND a live TOTP code even though the caller
   * is already authenticated: the codes are a standing bypass of the second
   * factor, so minting them must cost as much as signing in does.
   */
  async regenerateRecoveryCodes(
    adminId: string,
    password: string,
    code: string,
    meta: RequestMeta,
  ) {
    const [admin] = await this.repo.findById(adminId);
    if (!admin) throw new UnauthorizedException('Admin not found');
    if (!compareSync(password, admin.passwordHash)) {
      throw new BadRequestException('Password is incorrect.');
    }
    if (!this.totp.verifyCode(admin.totpSecret, code)) {
      this.audit.recordSafe(this.actor(meta, admin), {
        action: AUDIT_ACTIONS.ADMIN_2FA_VERIFICATION_FAILED,
        entityType: 'admin_user',
        entityId: admin.id,
        module: AUDIT_MODULES.SECURITY,
        outcome: AUDIT_OUTCOME.DENIED,
        reason: 'recovery_code_regeneration',
      });
      throw new UnauthorizedException('That authenticator code is not valid.');
    }

    const recoveryCodes = await this.totp.issueRecoveryCodes(adminId);
    this.audit.recordSafe(this.actor(meta, admin), {
      action: AUDIT_ACTIONS.ADMIN_RECOVERY_CODES_REGENERATED,
      entityType: 'admin_user',
      entityId: adminId,
      module: AUDIT_MODULES.SECURITY,
      newValues: { recoveryCodesRemaining: recoveryCodes.length },
    });
    void this.mail.sendRecoveryCodesRegenerated(admin.email, {
      ipAddress: meta.ip,
      deviceLabel: parseClient(meta.userAgent).deviceLabel,
    });

    return { recoveryCodes };
  }

  // ─── Super Admin reset ─────────────────────────────────────────────────────

  /**
   * Clear another admin's second factor so they can enrol a fresh one.
   *
   * This DISABLES nothing permanently: the account is put back into
   * `two_factor_status = required`, which the login flow treats as "must enrol
   * before proceeding". There is no code path that leaves an admin able to sign
   * in with a password alone.
   */
  async resetTwoFactorFor(
    targetAdminId: string,
    actor: { id: string; email: string; role: string },
    meta: RequestMeta,
    reason?: string,
  ) {
    const [target] = await this.repo.findById(targetAdminId);
    if (!target) throw new BadRequestException('Admin not found');

    // Resetting the second factor on the last remaining super admin would leave
    // the platform with no account that can complete a privileged action until
    // someone re-enrols — refuse unless another one exists.
    const [targetRole] = await this.repo.findRole(target.roleId);
    if (targetRole?.name === 'super_admin' && targetAdminId !== actor.id) {
      const others = await this.repo.countActiveSuperAdmins(targetAdminId);
      if (others === 0) {
        throw new ForbiddenException(
          'Cannot reset two-factor authentication on the only remaining Super Admin.',
        );
      }
    }

    await this.repo.updateAdmin(targetAdminId, {
      totpSecret: null,
      totpEnrolledAt: null,
      twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.REQUIRED,
      failedLoginAttempts: 0,
      lockedUntil: null,
    });
    // The old recovery codes were minted against the authenticator we just
    // removed, so they must not survive it. The account gets a fresh set only
    // when it completes enrolment again.
    await this.totp.clearRecoveryCodes(targetAdminId);
    await this.repo.bumpSecurityVersion(targetAdminId);
    await this.sessions.revokeAll(targetAdminId, SESSION_REVOKE_REASONS.TWO_FACTOR_RESET);

    await this.audit.record(
      {
        adminUserId: actor.id,
        email: actor.email,
        role: actor.role,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      },
      {
        action: AUDIT_ACTIONS.ADMIN_2FA_RESET,
        entityType: 'admin_user',
        entityId: targetAdminId,
        targetAdminId,
        module: AUDIT_MODULES.SECURITY,
        reason,
        newValues: { twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.REQUIRED },
      },
    );

    void this.mail.sendTwoFactorReset({
      to: target.email,
      resetBy: actor.email,
      ctx: { ipAddress: meta.ip },
    });

    return {
      message:
        'Two-factor authentication reset. The administrator must set up a new authenticator at their next sign-in.',
    };
  }
}
