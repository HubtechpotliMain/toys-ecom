import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { compareSync } from 'bcryptjs';
import { ADMIN_STATUS, ADMIN_TWO_FACTOR_STATUS, type adminUsers } from '@repo/database';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminSessionService, SESSION_REVOKE_REASONS } from './admin-session.service';
import { AdminTotpService } from './admin-totp.service';
import { AdminSecurityMailService } from './admin-security-mail.service';
import { TokenService } from '../auth/auth.helpers';
import { RbacService } from '../rbac/rbac.service';
import { AuditService, type AuditActor } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES, AUDIT_OUTCOME } from '../audit/audit.events';
import { parseClient } from './admin-device.util';
import {
  ADMIN_MAX_2FA_ATTEMPTS,
  LOCKOUT_DURATION_MS,
  MAX_LOGIN_ATTEMPTS,
} from '../../common/constants';

/** A full `admin_users` row as selected by the repository. */
export type AdminRow = typeof adminUsers.$inferSelect;

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
  requestId?: string;
}

/** Everything the client needs after a completed sign-in. */
export interface AuthenticatedResult {
  status: 'authenticated';
  admin: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    permissions: string[];
    status: string;
    twoFactorStatus: string;
  };
  tokens: { accessToken: string; sessionToken: string; expiresIn: number };
  sessionTtlMs: number;
}

export type LoginResult =
  | { status: 'mfa_required'; mfaToken: string; expiresInSeconds: number }
  | { status: 'mfa_setup_required'; mfaToken: string; expiresInSeconds: number };

/**
 * Admin sign-in.
 *
 * The password step never issues an access token or a session. It returns a
 * short-lived, single-purpose MFA challenge token; only after the second factor
 * is satisfied does a device session come into existence. There is deliberately
 * no code path that produces an authenticated admin session without a verified
 * second factor.
 */
@Injectable()
export class AdminAuthService {
  private readonly logger = new Logger(AdminAuthService.name);

  constructor(
    private readonly repo: AdminAuthRepository,
    private readonly tokens: TokenService,
    private readonly rbac: RbacService,
    private readonly sessions: AdminSessionService,
    private readonly totp: AdminTotpService,
    private readonly mail: AdminSecurityMailService,
    private readonly audit: AuditService,
  ) {}

  private isLocked(lockedUntil: Date | null | undefined) {
    return lockedUntil != null && lockedUntil > new Date();
  }

  private actor(meta: RequestMeta, admin?: { id: string; email: string }, role?: string): AuditActor {
    return {
      adminUserId: admin?.id,
      email: admin?.email,
      role,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    };
  }

  /**
   * Uniform failure for every unsuccessful sign-in.
   *
   * Wrong password, unknown email, disabled account and suspended account all
   * produce the identical message and the identical amount of work, so the
   * endpoint cannot be used to enumerate which admin addresses exist or which
   * accounts have been off-boarded.
   */
  private invalidCredentials(): never {
    throw new UnauthorizedException('Invalid email, password, or verification code');
  }

  // ─── Step 1: password ──────────────────────────────────────────────────────

  async login(email: string, password: string, meta: RequestMeta): Promise<LoginResult> {
    const normalizedEmail = email.toLowerCase().trim();
    const [admin] = await this.repo.findByEmail(normalizedEmail);

    if (!admin) {
      // Spend a comparable amount of time hashing so a missing account is not
      // distinguishable from a wrong password by response latency.
      compareSync(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
      await this.repo.logLogin({
        email: normalizedEmail,
        success: false,
        failureReason: 'unknown_account',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      this.audit.recordSafe(this.actor(meta), {
        action: AUDIT_ACTIONS.ADMIN_LOGIN_FAILED,
        entityType: 'admin_user',
        module: AUDIT_MODULES.AUTH,
        outcome: AUDIT_OUTCOME.DENIED,
        reason: 'unknown_account',
        newValues: { email: normalizedEmail },
      });
      this.invalidCredentials();
    }

    if (this.isLocked(admin.lockedUntil)) {
      this.audit.recordSafe(this.actor(meta, admin), {
        action: AUDIT_ACTIONS.ADMIN_LOGIN_FAILED,
        entityType: 'admin_user',
        entityId: admin.id,
        module: AUDIT_MODULES.AUTH,
        outcome: AUDIT_OUTCOME.DENIED,
        reason: 'account_locked',
      });
      throw new ForbiddenException(
        'Too many failed attempts. This account is temporarily locked — try again in a few minutes.',
      );
    }

    const passwordValid = compareSync(password, admin.passwordHash);
    if (!passwordValid) {
      await this.registerFailedAttempt(admin, meta, 'invalid_password');
      this.invalidCredentials();
    }

    // Account state is checked only AFTER the password, so the response for a
    // disabled account is indistinguishable from a wrong password to anyone who
    // does not already hold valid credentials.
    if (admin.status === ADMIN_STATUS.DISABLED || admin.status === ADMIN_STATUS.SUSPENDED) {
      await this.repo.logLogin({
        adminUserId: admin.id,
        email: admin.email,
        success: false,
        failureReason: `account_${admin.status}`,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      this.audit.recordSafe(this.actor(meta, admin), {
        action: AUDIT_ACTIONS.ADMIN_LOGIN_FAILED,
        entityType: 'admin_user',
        entityId: admin.id,
        module: AUDIT_MODULES.AUTH,
        outcome: AUDIT_OUTCOME.DENIED,
        reason: `account_${admin.status}`,
      });
      this.invalidCredentials();
    }

    if (admin.status === ADMIN_STATUS.INVITED) {
      throw new BadRequestException(
        'This account has not been activated yet. Use the invitation link that was emailed to you.',
      );
    }

    // Password was correct: clear the failure counter before the second factor,
    // so a mistyped TOTP code never contributes to a password lockout.
    await this.repo.updateAdmin(admin.id, { failedLoginAttempts: 0, lockedUntil: null });

    const enrolled =
      admin.twoFactorStatus === ADMIN_TWO_FACTOR_STATUS.ENABLED && Boolean(admin.totpSecret);

    const mfaToken = await this.tokens.issueMfaChallengeToken({
      id: admin.id,
      email: admin.email,
      purpose: enrolled ? 'verify' : 'enrol',
    });

    if (!enrolled) {
      this.audit.recordSafe(this.actor(meta, admin), {
        action: AUDIT_ACTIONS.ADMIN_2FA_SETUP_STARTED,
        entityType: 'admin_user',
        entityId: admin.id,
        module: AUDIT_MODULES.AUTH,
      });
    }

    return {
      status: enrolled ? 'mfa_required' : 'mfa_setup_required',
      mfaToken,
      expiresInSeconds: 300,
    };
  }

  private async registerFailedAttempt(
    admin: { id: string; email: string; failedLoginAttempts: number | null },
    meta: RequestMeta,
    reason: string,
  ) {
    const attempts = (admin.failedLoginAttempts ?? 0) + 1;
    const updates: { failedLoginAttempts: number; lockedUntil?: Date } = {
      failedLoginAttempts: attempts,
    };
    const locked = attempts >= MAX_LOGIN_ATTEMPTS;
    if (locked) updates.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);

    await this.repo.updateAdmin(admin.id, updates);
    await this.repo.logLogin({
      adminUserId: admin.id,
      email: admin.email,
      success: false,
      failureReason: reason,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });
    this.audit.recordSafe(this.actor(meta, admin), {
      action: locked ? AUDIT_ACTIONS.ADMIN_LOCKED_OUT : AUDIT_ACTIONS.ADMIN_LOGIN_FAILED,
      entityType: 'admin_user',
      entityId: admin.id,
      module: AUDIT_MODULES.AUTH,
      outcome: AUDIT_OUTCOME.DENIED,
      reason,
      newValues: { failedAttempts: attempts, locked },
    });
  }

  // ─── Step 2: second factor ─────────────────────────────────────────────────

  /** Complete sign-in with a TOTP code from an already-enrolled authenticator. */
  async verifyMfa(mfaToken: string, code: string, meta: RequestMeta): Promise<AuthenticatedResult> {
    const challenge = await this.tokens.verifyMfaChallengeToken(mfaToken);
    if (!challenge || challenge.purpose !== 'verify') {
      throw new UnauthorizedException('Verification session expired — sign in again.');
    }

    const [admin] = await this.repo.findById(challenge.sub);
    if (!admin || admin.status !== ADMIN_STATUS.ACTIVE) this.invalidCredentials();
    if (this.isLocked(admin.lockedUntil)) {
      throw new ForbiddenException('Too many failed attempts. Try again in a few minutes.');
    }

    if (!this.totp.verifyCode(admin.totpSecret, code)) {
      await this.registerFailed2fa(admin, meta);
      throw new UnauthorizedException('That code is not valid. Check your authenticator app.');
    }

    return this.completeSignIn(admin, meta, 'totp');
  }

  /**
   * Complete sign-in with a single-use recovery code.
   *
   * This is the "lost my phone" path. It authenticates, but the account is left
   * flagged so the admin is pushed to re-enrol a new authenticator: a recovery
   * code is a way back in, not a replacement second factor.
   */
  async verifyRecoveryCode(
    mfaToken: string,
    recoveryCode: string,
    meta: RequestMeta,
  ): Promise<AuthenticatedResult> {
    const challenge = await this.tokens.verifyMfaChallengeToken(mfaToken);
    if (!challenge || challenge.purpose !== 'verify') {
      throw new UnauthorizedException('Verification session expired — sign in again.');
    }

    const [admin] = await this.repo.findById(challenge.sub);
    if (!admin || admin.status !== ADMIN_STATUS.ACTIVE) this.invalidCredentials();
    if (this.isLocked(admin.lockedUntil)) {
      throw new ForbiddenException('Too many failed attempts. Try again in a few minutes.');
    }

    const consumed = await this.totp.consumeRecoveryCode(admin.id, recoveryCode);
    if (!consumed) {
      await this.registerFailed2fa(admin, meta);
      throw new UnauthorizedException('That recovery code is not valid or has already been used.');
    }

    const remaining = await this.totp.countRemainingRecoveryCodes(admin.id);
    this.audit.recordSafe(this.actor(meta, admin), {
      action: AUDIT_ACTIONS.ADMIN_RECOVERY_CODE_USED,
      entityType: 'admin_user',
      entityId: admin.id,
      module: AUDIT_MODULES.AUTH,
      newValues: { recoveryCodesRemaining: remaining },
    });
    void this.mail.sendRecoveryCodeUsed(admin.email, remaining, {
      ipAddress: meta.ip,
      deviceLabel: parseClient(meta.userAgent).deviceLabel,
    });

    return this.completeSignIn(admin, meta, 'recovery_code');
  }

  private async registerFailed2fa(
    admin: { id: string; email: string; failedLoginAttempts: number | null },
    meta: RequestMeta,
  ) {
    const attempts = (admin.failedLoginAttempts ?? 0) + 1;
    const updates: { failedLoginAttempts: number; lockedUntil?: Date } = {
      failedLoginAttempts: attempts,
    };
    // A six-digit code is only ~20 bits; without a lockout an attacker holding
    // the password could walk the whole space. This is the control that makes
    // TOTP meaningful.
    if (attempts >= ADMIN_MAX_2FA_ATTEMPTS) {
      updates.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
    }
    await this.repo.updateAdmin(admin.id, updates);
    this.audit.recordSafe(this.actor(meta, admin), {
      action: AUDIT_ACTIONS.ADMIN_2FA_VERIFICATION_FAILED,
      entityType: 'admin_user',
      entityId: admin.id,
      module: AUDIT_MODULES.AUTH,
      outcome: AUDIT_OUTCOME.DENIED,
      newValues: { failedAttempts: attempts },
    });
  }

  /** Mint the session and access token once both factors are satisfied. */
  async completeSignIn(
    admin: AdminRow,
    meta: RequestMeta,
    method: 'totp' | 'recovery_code' | 'enrolment',
  ): Promise<AuthenticatedResult> {
    const [role] = await this.repo.findRole(admin.roleId);
    const roleName = role?.name ?? 'admin';

    const session = await this.sessions.create(
      admin.id,
      { ip: meta.ip, userAgent: meta.userAgent },
      { mfaVerified: true },
    );

    const issued = await this.tokens.issueAdminToken({
      id: admin.id,
      email: admin.email,
      role: roleName,
      securityVersion: admin.securityVersion,
      sessionId: session.sessionId,
    });

    await this.repo.updateAdmin(admin.id, { failedLoginAttempts: 0, lockedUntil: null });
    await this.repo.updateLastLogin(admin.id);
    await this.repo.logLogin({
      adminUserId: admin.id,
      email: admin.email,
      success: true,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    const actor = { ...this.actor(meta, admin, roleName), sessionId: session.sessionId };
    this.audit.recordSafe(actor, {
      action: AUDIT_ACTIONS.ADMIN_LOGIN_SUCCESS,
      entityType: 'admin_user',
      entityId: admin.id,
      module: AUDIT_MODULES.AUTH,
      newValues: { authMethod: method, deviceLabel: session.deviceLabel },
    });
    this.audit.recordSafe(actor, {
      action: AUDIT_ACTIONS.ADMIN_SESSION_CREATED,
      entityType: 'admin_session',
      entityId: session.sessionId,
      module: AUDIT_MODULES.AUTH,
      newValues: { deviceLabel: session.deviceLabel, expiresAt: session.expiresAt.toISOString() },
    });

    if (session.isNewDevice) {
      // Notification only — a new device is never blocked, because an
      // administrator dealing with a broken laptop must still be able to work.
      void this.mail.sendNewDeviceSignIn(admin.email, {
        ipAddress: meta.ip,
        deviceLabel: session.deviceLabel,
      });
    }

    const permissions = await this.rbac.getAdminPermissions(admin.id);

    return {
      status: 'authenticated',
      admin: {
        id: admin.id,
        email: admin.email,
        firstName: admin.firstName,
        lastName: admin.lastName,
        role: roleName,
        permissions,
        status: admin.status,
        twoFactorStatus: admin.twoFactorStatus,
      },
      tokens: {
        accessToken: issued.accessToken,
        sessionToken: session.sessionToken,
        expiresIn: issued.expiresIn,
      },
      sessionTtlMs: session.ttlMs,
    };
  }

  // ─── Session lifecycle ─────────────────────────────────────────────────────

  /**
   * Exchange a session cookie for a fresh access token, rotating the session
   * credential in the process.
   */
  async refresh(sessionToken: string, meta: RequestMeta) {
    const outcome = await this.sessions.rotate(sessionToken, {
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    if (outcome.status !== 'rotated' && outcome.status !== 'replayed') {
      // One structured line per rejected refresh, so "why was I signed out"
      // can be answered from the logs. Never the token, never the cookie.
      this.logger.warn(
        JSON.stringify({
          event: 'admin_refresh_rejected',
          outcome: outcome.status,
          reason:
            outcome.status === 'expired'
              ? outcome.reason
              : outcome.status === 'revoked' && outcome.reuseDetected
                ? 'token_reuse'
                : outcome.status,
          sessionId: outcome.status === 'revoked' ? outcome.sessionId : undefined,
          requestId: meta.requestId,
        }),
      );
    }

    if (outcome.status === 'unknown' || outcome.status === 'expired') {
      throw new UnauthorizedException('Admin session expired — sign in again.');
    }
    if (outcome.status === 'revoked') {
      if (outcome.reuseDetected && outcome.sessionId) {
        this.audit.recordSafe(
          { ...this.actor(meta), adminUserId: outcome.adminUserId, sessionId: outcome.sessionId },
          {
            action: AUDIT_ACTIONS.ADMIN_SESSION_REPLAY_DETECTED,
            entityType: 'admin_session',
            entityId: outcome.sessionId,
            module: AUDIT_MODULES.AUTH,
            outcome: AUDIT_OUTCOME.DENIED,
            reason: SESSION_REVOKE_REASONS.TOKEN_REPLAY,
          },
        );
      }
      throw new UnauthorizedException('Admin session is no longer valid — sign in again.');
    }

    const [admin] = await this.repo.findById(outcome.adminUserId);
    if (!admin || admin.status !== ADMIN_STATUS.ACTIVE) {
      // A disabled account must lose access immediately, not at session expiry.
      await this.sessions.revoke(outcome.sessionId, SESSION_REVOKE_REASONS.ACCOUNT_DISABLED);
      throw new UnauthorizedException('This account is no longer active.');
    }

    const [role] = await this.repo.findRole(admin.roleId);
    const issued = await this.tokens.issueAdminToken({
      id: admin.id,
      email: admin.email,
      role: role?.name ?? 'admin',
      securityVersion: admin.securityVersion,
      sessionId: outcome.sessionId,
    });

    await this.sessions.touch(outcome.sessionId);

    return {
      tokens: {
        accessToken: issued.accessToken,
        expiresIn: issued.expiresIn,
        // On the concurrent-replay path there is no new credential to hand
        // back: the winner of the race already set the cookie this browser
        // holds. Re-setting a stale value here is exactly what causes the
        // "randomly signed out" class of bug.
        ...(outcome.status === 'rotated' ? { sessionToken: outcome.sessionToken } : {}),
      },
      rotated: outcome.status === 'rotated',
      ...(outcome.status === 'rotated' ? { sessionTtlUntil: outcome.expiresAt } : {}),
    };
  }

  async me(adminId: string) {
    const [admin] = await this.repo.findById(adminId);
    if (!admin) throw new UnauthorizedException('Admin not found');
    const [role] = await this.repo.findRole(admin.roleId);
    const permissions = await this.rbac.getAdminPermissions(admin.id);
    const recoveryCodesRemaining = await this.totp.countRemainingRecoveryCodes(admin.id);
    return {
      id: admin.id,
      email: admin.email,
      firstName: admin.firstName,
      lastName: admin.lastName,
      role: role?.name ?? 'admin',
      permissions,
      status: admin.status,
      twoFactorStatus: admin.twoFactorStatus,
      twoFactorEnrolledAt: admin.totpEnrolledAt,
      recoveryCodesRemaining,
      passwordChangedAt: admin.passwordChangedAt,
      lastLoginAt: admin.lastLoginAt,
    };
  }

  /** Sign out the CURRENT device only — other devices stay signed in (§21). */
  async logout(sessionToken: string | undefined, meta: RequestMeta, actorAdminId?: string) {
    if (!sessionToken) return { message: 'Logged out' };
    const session = await this.sessions.revokeByToken(
      sessionToken,
      SESSION_REVOKE_REASONS.LOGOUT,
    );
    if (session) {
      const [admin] = await this.repo.findById(session.adminUserId);
      this.audit.recordSafe(
        { ...this.actor(meta, admin ?? undefined), sessionId: session.id },
        {
          action: AUDIT_ACTIONS.ADMIN_LOGOUT,
          entityType: 'admin_session',
          entityId: session.id,
          module: AUDIT_MODULES.AUTH,
        },
      );
    }
    void actorAdminId;
    return { message: 'Logged out' };
  }

  listSessions(adminId: string, currentSessionId?: string) {
    return this.sessions.list(adminId, currentSessionId);
  }

  async revokeSession(adminId: string, sessionId: string, meta: RequestMeta) {
    const [session] = await this.repo.findSessionById(sessionId, adminId);
    if (!session) throw new BadRequestException('Session not found');
    await this.sessions.revoke(session.id, SESSION_REVOKE_REASONS.SELF_REVOKED);
    const [admin] = await this.repo.findById(adminId);
    this.audit.recordSafe(this.actor(meta, admin ?? undefined), {
      action: AUDIT_ACTIONS.ADMIN_SESSION_REVOKED,
      entityType: 'admin_session',
      entityId: session.id,
      module: AUDIT_MODULES.AUTH,
      newValues: { deviceLabel: session.deviceLabel },
    });
    return { message: 'Session revoked' };
  }

  /** Revoke every other device, keeping the caller signed in (§21). */
  async revokeOtherSessions(adminId: string, currentSessionId: string, meta: RequestMeta) {
    await this.sessions.revokeAll(adminId, SESSION_REVOKE_REASONS.LOGOUT_OTHERS, currentSessionId);
    const [admin] = await this.repo.findById(adminId);
    this.audit.recordSafe(
      { ...this.actor(meta, admin ?? undefined), sessionId: currentSessionId },
      {
        action: AUDIT_ACTIONS.ADMIN_ALL_SESSIONS_REVOKED,
        entityType: 'admin_user',
        entityId: adminId,
        module: AUDIT_MODULES.AUTH,
        reason: 'revoked_other_devices',
      },
    );
    return { message: 'All other sessions revoked' };
  }

  /** Used by the guard; kept for backward compatibility with existing callers. */
  validateSession(sessionToken: string) {
    return this.sessions.findActive(sessionToken);
  }
}
