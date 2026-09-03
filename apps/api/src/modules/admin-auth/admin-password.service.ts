import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { compareSync, hashSync } from 'bcryptjs';
import { generateSecureToken, hashToken } from '@repo/utils';
import { ADMIN_STATUS } from '@repo/database';
import { AppConfigService } from '../../config/config.service';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminSecurityRepository } from './admin-security.repository';
import { AdminSecurityMailService } from './admin-security-mail.service';
import { AdminSessionService, SESSION_REVOKE_REASONS } from './admin-session.service';
import { AuditService, type AuditActor } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES, AUDIT_OUTCOME } from '../audit/audit.events';
import { checkAdminPassword } from './admin-password.policy';
import { parseClient } from './admin-device.util';
import type { RequestMeta } from './admin-auth.service';
import {
  ADMIN_PASSWORD_HISTORY_LIMIT,
  ADMIN_PASSWORD_RESET_TTL_MS,
} from '../../common/constants';

/** bcrypt cost. 12 matches the existing codebase and is ~250ms on current hardware. */
const BCRYPT_ROUNDS = 12;

/** Per-account cap on reset emails, independent of the IP-level throttle. */
const MAX_RESET_REQUESTS_PER_HOUR = 5;

@Injectable()
export class AdminPasswordService {
  private readonly logger = new Logger(AdminPasswordService.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly repo: AdminAuthRepository,
    private readonly securityRepo: AdminSecurityRepository,
    private readonly mail: AdminSecurityMailService,
    private readonly sessions: AdminSessionService,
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

  /** Validate against policy and against recently-used passwords. */
  private async assertUsable(
    admin: { id: string; email: string; firstName: string; lastName: string; passwordHash: string },
    newPassword: string,
  ) {
    const result = checkAdminPassword(newPassword, {
      email: admin.email,
      firstName: admin.firstName,
      lastName: admin.lastName,
    });
    if (!result.ok) throw new BadRequestException(result.errors[0]);

    if (compareSync(newPassword, admin.passwordHash)) {
      throw new BadRequestException('Choose a password you have not used before.');
    }
    const history = await this.securityRepo.recentPasswordHashes(
      admin.id,
      ADMIN_PASSWORD_HISTORY_LIMIT,
    );
    if (history.some((row) => compareSync(newPassword, row.passwordHash))) {
      throw new BadRequestException(
        `Choose a password you have not used in your last ${ADMIN_PASSWORD_HISTORY_LIMIT} passwords.`,
      );
    }
  }

  /** Persist a new password and record the old one in history. */
  private async applyNewPassword(adminId: string, previousHash: string, newPassword: string) {
    const passwordHash = hashSync(newPassword, BCRYPT_ROUNDS);
    await this.securityRepo.addPasswordHistory(adminId, previousHash);
    await this.securityRepo.prunePasswordHistory(adminId);
    await this.repo.updateAdmin(adminId, {
      passwordHash,
      passwordChangedAt: new Date(),
      failedLoginAttempts: 0,
      lockedUntil: null,
    });
    return passwordHash;
  }

  // ─── Self-service change ───────────────────────────────────────────────────

  /**
   * Change your own password.
   *
   * Per §21 the CURRENT device stays signed in and every other device is
   * signed out. That is the behaviour people expect from every consumer
   * service, and signing the actor out of the tab they are working in adds no
   * security — they have just proved they hold the current password.
   */
  async changePassword(
    adminId: string,
    currentPassword: string,
    newPassword: string,
    meta: RequestMeta,
    currentSessionId?: string,
  ) {
    const [admin] = await this.repo.findById(adminId);
    if (!admin) throw new UnauthorizedException('Admin not found');

    if (!compareSync(currentPassword, admin.passwordHash)) {
      this.audit.recordSafe(this.actor(meta, admin), {
        action: AUDIT_ACTIONS.ADMIN_PASSWORD_CHANGED,
        entityType: 'admin_user',
        entityId: adminId,
        module: AUDIT_MODULES.SECURITY,
        outcome: AUDIT_OUTCOME.DENIED,
        reason: 'current_password_incorrect',
      });
      throw new BadRequestException('Current password is incorrect');
    }

    await this.assertUsable(admin, newPassword);
    await this.applyNewPassword(adminId, admin.passwordHash, newPassword);
    await this.sessions.revokeAll(
      adminId,
      SESSION_REVOKE_REASONS.PASSWORD_CHANGED,
      currentSessionId,
    );

    await this.audit.record(
      { ...this.actor(meta, admin), sessionId: currentSessionId },
      {
        action: AUDIT_ACTIONS.ADMIN_PASSWORD_CHANGED,
        entityType: 'admin_user',
        entityId: adminId,
        module: AUDIT_MODULES.SECURITY,
        // Deliberately no old/new values: there is nothing safe to record about
        // a password beyond the fact that it changed.
        newValues: { passwordChangedAt: new Date().toISOString() },
      },
    );

    void this.mail.sendPasswordChanged(admin.email, {
      ipAddress: meta.ip,
      deviceLabel: parseClient(meta.userAgent).deviceLabel,
    });

    return { message: 'Password changed. All your other devices have been signed out.' };
  }

  // ─── Forgot password ───────────────────────────────────────────────────────

  /**
   * Request a reset link.
   *
   * ALWAYS returns the same response, whether or not the address belongs to an
   * admin account. The endpoint must not be usable to discover which addresses
   * have admin access — that list is exactly what an attacker wants first.
   */
  async requestReset(email: string, meta: RequestMeta) {
    const generic = {
      message:
        'If that email belongs to an administrator account, a password reset link is on its way.',
    };

    const [admin] = await this.repo.findByEmail(email.toLowerCase().trim());
    if (!admin) return generic;
    if (admin.status === ADMIN_STATUS.DISABLED || admin.status === ADMIN_STATUS.INVITED) {
      return generic;
    }

    const recent = await this.securityRepo.countRecentResetRequests(admin.id, 3600_000);
    if (recent >= MAX_RESET_REQUESTS_PER_HOUR) {
      // Silently stop sending rather than telling the caller they hit a limit —
      // a distinguishable response would itself confirm the account exists.
      this.logger.warn(`Password reset rate limit reached for admin ${admin.id}`);
      return generic;
    }

    const token = generateSecureToken(48);
    await this.securityRepo.createPasswordReset({
      adminUserId: admin.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + ADMIN_PASSWORD_RESET_TTL_MS),
      requestIp: meta.ip,
    });

    this.audit.recordSafe(this.actor(meta, admin), {
      action: AUDIT_ACTIONS.ADMIN_PASSWORD_RESET_REQUESTED,
      entityType: 'admin_user',
      entityId: admin.id,
      module: AUDIT_MODULES.SECURITY,
      // The raw token is never logged, never audited, and exists only in the email.
    });

    void this.mail.sendPasswordReset({
      to: admin.email,
      resetUrl: `${this.config.adminAppUrl}/reset-password?token=${encodeURIComponent(token)}`,
      expiresInMinutes: Math.round(ADMIN_PASSWORD_RESET_TTL_MS / 60000),
    });

    return generic;
  }

  /**
   * Complete a reset.
   *
   * Every session is revoked — unlike a voluntary change, whoever holds this
   * link may be recovering from a compromise, so no existing device is trusted.
   * Two-factor enrolment is deliberately left INTACT: a reset link proves
   * control of an inbox, which must never be enough to strip the second factor.
   */
  async completeReset(token: string, newPassword: string, meta: RequestMeta) {
    const [reset] = await this.securityRepo.findUsablePasswordResetByHash(hashToken(token));
    if (!reset) {
      throw new BadRequestException('This reset link is invalid or has expired.');
    }

    const [admin] = await this.repo.findById(reset.adminUserId);
    if (!admin || admin.status === ADMIN_STATUS.DISABLED) {
      throw new BadRequestException('This reset link is invalid or has expired.');
    }

    await this.assertUsable(admin, newPassword);

    // Compare-and-set: a link raced by two requests is consumed exactly once.
    const consumed = await this.securityRepo.consumePasswordReset(reset.id);
    if (!consumed) {
      throw new BadRequestException('This reset link has already been used.');
    }

    await this.applyNewPassword(admin.id, admin.passwordHash, newPassword);
    await this.securityRepo.invalidatePasswordResets(admin.id);
    await this.repo.bumpSecurityVersion(admin.id);
    await this.sessions.revokeAll(admin.id, SESSION_REVOKE_REASONS.PASSWORD_RESET);

    await this.audit.record(this.actor(meta, admin), {
      action: AUDIT_ACTIONS.ADMIN_PASSWORD_RESET_COMPLETED,
      entityType: 'admin_user',
      entityId: admin.id,
      module: AUDIT_MODULES.SECURITY,
      newValues: { passwordChangedAt: new Date().toISOString(), sessionsRevoked: true },
    });

    void this.mail.sendPasswordChanged(admin.email, {
      ipAddress: meta.ip,
      deviceLabel: parseClient(meta.userAgent).deviceLabel,
    });

    return {
      message: 'Password updated. Sign in with your new password and your authenticator app.',
    };
  }

  // ─── Super Admin forced reset ──────────────────────────────────────────────

  /**
   * Force a reset on another admin. Issues them a reset link rather than
   * setting a password on their behalf — no administrator should ever know
   * another's password.
   */
  async forceReset(
    targetAdminId: string,
    actor: { id: string; email: string; role: string },
    meta: RequestMeta,
    reason?: string,
  ) {
    const [target] = await this.repo.findById(targetAdminId);
    if (!target) throw new BadRequestException('Admin not found');

    const token = generateSecureToken(48);
    await this.securityRepo.invalidatePasswordResets(targetAdminId);
    await this.securityRepo.createPasswordReset({
      adminUserId: targetAdminId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + ADMIN_PASSWORD_RESET_TTL_MS),
      initiatedBy: actor.id,
      requestIp: meta.ip,
    });
    await this.repo.bumpSecurityVersion(targetAdminId);
    await this.sessions.revokeAll(targetAdminId, SESSION_REVOKE_REASONS.PASSWORD_RESET);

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
        action: AUDIT_ACTIONS.ADMIN_PASSWORD_RESET_FORCED,
        entityType: 'admin_user',
        entityId: targetAdminId,
        targetAdminId,
        module: AUDIT_MODULES.SECURITY,
        reason,
        newValues: { sessionsRevoked: true },
      },
    );

    void this.mail.sendPasswordReset({
      to: target.email,
      resetUrl: `${this.config.adminAppUrl}/reset-password?token=${encodeURIComponent(token)}`,
      expiresInMinutes: Math.round(ADMIN_PASSWORD_RESET_TTL_MS / 60000),
      forcedBy: actor.email,
    });

    return {
      message:
        'Password reset link sent. Their active sessions have been signed out and they must choose a new password.',
    };
  }
}
