import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ADMIN_STATUS } from '@repo/database';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminInvitationService, type InvitingActor } from './admin-invitation.service';
import { AdminSessionService, SESSION_REVOKE_REASONS } from './admin-session.service';
import { AdminSecurityMailService } from './admin-security-mail.service';
import { AdminTotpService } from './admin-totp.service';
import { RbacRepository } from '../rbac/rbac.repository';
import { RbacService } from '../rbac/rbac.service';
import { AuditService, type AuditActor } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES } from '../audit/audit.events';
import type { RequestMeta } from './admin-auth.service';

export interface ActingAdmin {
  id: string;
  email: string;
  role: string;
}

/**
 * Super Admin management of other administrator accounts.
 *
 * Two invariants are enforced here and are the reason this lives in one place
 * rather than being spread across the RBAC controller:
 *
 *  * **No self-escalation.** An administrator can never raise their own
 *    privileges, assign themselves a role, or act on their own account through
 *    these endpoints.
 *  * **The recovery path survives.** The last enabled Super Admin cannot be
 *    disabled, demoted or locked out, so the platform always retains an account
 *    capable of restoring access.
 */
@Injectable()
export class AdminManagementService {
  constructor(
    private readonly repo: AdminAuthRepository,
    private readonly rbacRepo: RbacRepository,
    private readonly rbac: RbacService,
    private readonly invitations: AdminInvitationService,
    private readonly sessions: AdminSessionService,
    private readonly totp: AdminTotpService,
    private readonly mail: AdminSecurityMailService,
    private readonly audit: AuditService,
  ) {}

  private auditActor(actor: ActingAdmin, meta: RequestMeta, sessionId?: string): AuditActor {
    return {
      adminUserId: actor.id,
      email: actor.email,
      role: actor.role,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      sessionId,
    };
  }

  private toInvitingActor(actor: ActingAdmin): InvitingActor {
    return { id: actor.id, email: actor.email, role: actor.role };
  }

  /**
   * Nobody administers themselves through these endpoints.
   *
   * Self-service actions (own password, own 2FA, own sessions) have their own
   * routes that require the current credentials. Allowing an admin to target
   * their own row here is exactly how a "reset 2FA" button becomes a way to
   * shed the second factor.
   */
  private assertNotSelf(actorId: string, targetId: string, action: string) {
    if (actorId === targetId) {
      throw new ForbiddenException(
        `You cannot ${action} your own account here — use the account security page.`,
      );
    }
  }

  /** Refuse anything that would remove the final Super Admin. */
  private async assertRecoveryPathSurvives(targetAdminId: string) {
    const [target] = await this.repo.findById(targetAdminId);
    if (!target) return;
    const [role] = await this.repo.findRole(target.roleId);
    if (role?.name !== 'super_admin') return;
    if (target.status !== ADMIN_STATUS.ACTIVE) return;

    const remaining = await this.repo.countActiveSuperAdmins(targetAdminId);
    if (remaining === 0) {
      throw new ForbiddenException(
        'This is the only active Super Admin. Promote another administrator first.',
      );
    }
  }

  // ─── Listing ───────────────────────────────────────────────────────────────

  async list() {
    const admins = await this.rbacRepo.listAdmins();
    const roles = await this.rbacRepo.listRoles();
    const roleById = new Map(roles.map((r) => [r.id, r.name]));

    return Promise.all(
      admins.map(async (a) => {
        const [full] = await this.repo.findById(a.id);
        return {
          id: a.id,
          email: a.email,
          firstName: a.firstName,
          lastName: a.lastName,
          roleId: a.roleId,
          roleName: roleById.get(a.roleId) ?? 'unknown',
          isActive: a.isActive,
          status: full?.status ?? (a.isActive ? ADMIN_STATUS.ACTIVE : ADMIN_STATUS.DISABLED),
          twoFactorStatus: full?.twoFactorStatus ?? 'required',
          lastLoginAt: a.lastLoginAt,
          createdAt: a.createdAt,
          activeSessions: await this.repo.countActiveSessions(a.id),
          pendingInvitation: await this.invitations.pendingInvitationFor(a.id),
        };
      }),
    );
  }

  /** Roles that can be picked when inviting or re-roling an administrator. */
  async listAssignableRoles() {
    const roles = await this.rbacRepo.listRoles();
    return roles.map((r) => ({ id: r.id, name: r.name, description: r.description }));
  }

  // ─── Invitations ───────────────────────────────────────────────────────────

  invite(
    input: { email: string; firstName: string; lastName: string; roleId: string },
    actor: ActingAdmin,
    meta: RequestMeta,
  ) {
    return this.invitations.invite(input, this.toInvitingActor(actor), meta);
  }

  resendInvitation(targetId: string, actor: ActingAdmin, meta: RequestMeta) {
    this.assertNotSelf(actor.id, targetId, 're-invite');
    return this.invitations.resend(targetId, this.toInvitingActor(actor), meta);
  }

  cancelInvitation(targetId: string, actor: ActingAdmin, meta: RequestMeta) {
    this.assertNotSelf(actor.id, targetId, 'cancel the invitation for');
    return this.invitations.cancel(targetId, this.toInvitingActor(actor), meta);
  }

  // ─── Role and status ───────────────────────────────────────────────────────

  /**
   * Change another admin's role.
   *
   * Bumping `security_version` and revoking sessions is not housekeeping — it
   * is the control that makes §35 true. Without it, a demoted administrator
   * keeps working with their previous permissions until their token happens to
   * expire, and a long-lived device session would preserve the old privileges
   * for months.
   */
  async changeRole(
    targetId: string,
    roleId: string,
    actor: ActingAdmin,
    meta: RequestMeta,
    reason?: string,
  ) {
    this.assertNotSelf(actor.id, targetId, 'change the role on');

    const [target] = await this.repo.findById(targetId);
    if (!target) throw new BadRequestException('Admin not found');
    const [nextRole] = await this.repo.findRole(roleId);
    if (!nextRole) throw new BadRequestException('Role not found');
    const [currentRole] = await this.repo.findRole(target.roleId);

    if (nextRole.name === 'super_admin' && actor.role !== 'super_admin') {
      throw new ForbiddenException('Only a Super Admin can grant the Super Admin role.');
    }
    // Demoting the final Super Admin removes the recovery path just as surely
    // as disabling them.
    if (currentRole?.name === 'super_admin' && nextRole.name !== 'super_admin') {
      await this.assertRecoveryPathSurvives(targetId);
    }

    await this.repo.updateAdmin(targetId, { roleId });
    await this.repo.bumpSecurityVersion(targetId);
    await this.rbac.invalidateAdminPermissions(targetId);
    await this.sessions.revokeAll(targetId, SESSION_REVOKE_REASONS.ROLE_CHANGED);

    await this.audit.record(this.auditActor(actor, meta), {
      action: AUDIT_ACTIONS.ADMIN_ROLE_CHANGED,
      entityType: 'admin_user',
      entityId: targetId,
      targetAdminId: targetId,
      module: AUDIT_MODULES.ADMINS,
      reason,
      oldValues: { roleId: target.roleId, roleName: currentRole?.name },
      newValues: { roleId, roleName: nextRole.name },
    });

    void this.mail.sendRoleChanged({
      to: target.email,
      roleName: nextRole.name,
      changedBy: actor.email,
    });

    return { message: `Role changed to ${nextRole.name}. Their sessions have been signed out.` };
  }

  async setStatus(
    targetId: string,
    status: 'active' | 'suspended' | 'disabled',
    actor: ActingAdmin,
    meta: RequestMeta,
    reason?: string,
  ) {
    this.assertNotSelf(actor.id, targetId, 'change the status of');

    const [target] = await this.repo.findById(targetId);
    if (!target) throw new BadRequestException('Admin not found');
    if (status !== ADMIN_STATUS.ACTIVE) {
      await this.assertRecoveryPathSurvives(targetId);
    }

    await this.repo.updateAdmin(targetId, {
      status,
      // `is_active` is the legacy flag the rest of the codebase still filters
      // on; keep it in lockstep so no query sees a half-updated account.
      isActive: status === ADMIN_STATUS.ACTIVE,
      ...(status === ADMIN_STATUS.ACTIVE ? { failedLoginAttempts: 0, lockedUntil: null } : {}),
    });
    await this.repo.bumpSecurityVersion(targetId);
    await this.rbac.invalidateAdminPermissions(targetId);

    if (status !== ADMIN_STATUS.ACTIVE) {
      await this.sessions.revokeAll(targetId, SESSION_REVOKE_REASONS.ACCOUNT_DISABLED);
    }

    const action =
      status === ADMIN_STATUS.ACTIVE
        ? AUDIT_ACTIONS.ADMIN_ENABLED
        : status === ADMIN_STATUS.SUSPENDED
          ? AUDIT_ACTIONS.ADMIN_SUSPENDED
          : AUDIT_ACTIONS.ADMIN_DISABLED;

    await this.audit.record(this.auditActor(actor, meta), {
      action,
      entityType: 'admin_user',
      entityId: targetId,
      targetAdminId: targetId,
      module: AUDIT_MODULES.ADMINS,
      reason,
      oldValues: { status: target.status },
      newValues: { status },
    });

    void this.mail.sendAccountStatusChanged({
      to: target.email,
      status,
      changedBy: actor.email,
    });

    return { message: `Account is now ${status}.` };
  }

  // ─── Sessions ──────────────────────────────────────────────────────────────

  async listSessions(targetId: string) {
    return this.sessions.list(targetId);
  }

  async revokeAllSessions(
    targetId: string,
    actor: ActingAdmin,
    meta: RequestMeta,
    reason?: string,
  ) {
    const [target] = await this.repo.findById(targetId);
    if (!target) throw new BadRequestException('Admin not found');

    await this.sessions.revokeAll(targetId, SESSION_REVOKE_REASONS.ADMIN_REVOKED);
    await this.repo.bumpSecurityVersion(targetId);

    await this.audit.record(this.auditActor(actor, meta), {
      action: AUDIT_ACTIONS.ADMIN_ALL_SESSIONS_REVOKED,
      entityType: 'admin_user',
      entityId: targetId,
      targetAdminId: targetId,
      module: AUDIT_MODULES.SECURITY,
      reason,
    });

    return { message: 'All sessions for this administrator have been signed out.' };
  }

  async revokeSession(
    targetId: string,
    sessionId: string,
    actor: ActingAdmin,
    meta: RequestMeta,
  ) {
    const [session] = await this.repo.findSessionById(sessionId, targetId);
    if (!session) throw new BadRequestException('Session not found');

    await this.sessions.revoke(sessionId, SESSION_REVOKE_REASONS.ADMIN_REVOKED);
    await this.audit.record(this.auditActor(actor, meta), {
      action: AUDIT_ACTIONS.ADMIN_SESSION_REVOKED,
      entityType: 'admin_session',
      entityId: sessionId,
      targetAdminId: targetId,
      module: AUDIT_MODULES.SECURITY,
      newValues: { deviceLabel: session.deviceLabel },
    });
    return { message: 'Session revoked.' };
  }

  /** Security summary shown on the admin detail drawer. */
  async securityOverview(targetId: string) {
    const [admin] = await this.repo.findById(targetId);
    if (!admin) throw new BadRequestException('Admin not found');
    return {
      status: admin.status,
      twoFactorStatus: admin.twoFactorStatus,
      twoFactorEnrolledAt: admin.totpEnrolledAt,
      recoveryCodesRemaining: await this.totp.countRemainingRecoveryCodes(targetId),
      lastLoginAt: admin.lastLoginAt,
      passwordChangedAt: admin.passwordChangedAt,
      lockedUntil: admin.lockedUntil,
      activeSessions: await this.repo.countActiveSessions(targetId),
      pendingInvitation: await this.invitations.pendingInvitationFor(targetId),
    };
  }
}
