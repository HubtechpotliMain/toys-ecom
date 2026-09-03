import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { hashSync } from 'bcryptjs';
import { generateSecureToken, hashToken } from '@repo/utils';
import { ADMIN_STATUS, ADMIN_TWO_FACTOR_STATUS } from '@repo/database';
import { AppConfigService } from '../../config/config.service';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminSecurityRepository } from './admin-security.repository';
import { AdminSecurityMailService } from './admin-security-mail.service';
import { AuditService } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES } from '../audit/audit.events';
import { checkAdminPassword } from './admin-password.policy';
import type { RequestMeta } from './admin-auth.service';
import { ADMIN_INVITATION_TTL_MS } from '../../common/constants';

const BCRYPT_ROUNDS = 12;

export interface InvitingActor {
  id: string;
  email: string;
  role: string;
  name?: string;
}

/**
 * Admin onboarding by invitation.
 *
 * The Super Admin never chooses, sees, or transmits another administrator's
 * password. They create the account shell and the system emails a single-use
 * link; the new administrator sets their own password and enrols their own
 * authenticator. Nobody but the account holder ever knows the credential.
 *
 * The invitation token is 48 random bytes. Only its SHA-256 hash is stored, it
 * is never written to a log, and it is bound to one `admin_users` row — so it
 * cannot be replayed against a different account even if intercepted.
 */
@Injectable()
export class AdminInvitationService {
  constructor(
    private readonly config: AppConfigService,
    private readonly repo: AdminAuthRepository,
    private readonly securityRepo: AdminSecurityRepository,
    private readonly mail: AdminSecurityMailService,
    private readonly audit: AuditService,
  ) {}

  private buildAcceptUrl(token: string) {
    return `${this.config.adminAppUrl}/accept-invitation?token=${encodeURIComponent(token)}`;
  }

  /**
   * Mint a token, store its hash, and email the link. Any previously
   * outstanding invitation for the account is revoked first, so exactly one
   * link is ever live.
   */
  private async issueInvitation(
    admin: { id: string; email: string; firstName: string },
    roleName: string,
    actor: InvitingActor,
  ) {
    await this.securityRepo.revokeInvitationsForAdmin(admin.id);

    const token = generateSecureToken(48);
    await this.securityRepo.createInvitation({
      adminUserId: admin.id,
      email: admin.email,
      tokenHash: hashToken(token),
      invitedBy: actor.id,
      expiresAt: new Date(Date.now() + ADMIN_INVITATION_TTL_MS),
    });

    await this.mail.sendInvitation({
      to: admin.email,
      firstName: admin.firstName,
      roleName,
      invitedByName: actor.name || actor.email,
      acceptUrl: this.buildAcceptUrl(token),
      expiresInHours: Math.round(ADMIN_INVITATION_TTL_MS / 3600000),
    });
  }

  async invite(
    input: { email: string; firstName: string; lastName: string; roleId: string },
    actor: InvitingActor,
    meta: RequestMeta,
  ) {
    const email = input.email.toLowerCase().trim();
    const [existing] = await this.repo.findByEmail(email);
    if (existing) {
      throw new ConflictException('An administrator with that email address already exists.');
    }

    const [role] = await this.repo.findRole(input.roleId);
    if (!role) throw new BadRequestException('Role not found');
    if (role.name === 'super_admin' && actor.role !== 'super_admin') {
      throw new BadRequestException('Only a Super Admin can invite another Super Admin.');
    }

    // The account exists from this moment but cannot authenticate: `invited`
    // is rejected by the login flow, and the placeholder hash is a random value
    // nobody holds, so there is no window in which a weak default password works.
    const [admin] = await this.repo.createAdmin({
      email,
      passwordHash: hashSync(generateSecureToken(32), BCRYPT_ROUNDS),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      roleId: input.roleId,
      isActive: true,
      status: ADMIN_STATUS.INVITED,
      twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.REQUIRED,
    });

    await this.issueInvitation(admin!, role.name, actor);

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
        action: AUDIT_ACTIONS.ADMIN_INVITED,
        entityType: 'admin_user',
        entityId: admin!.id,
        targetAdminId: admin!.id,
        module: AUDIT_MODULES.ADMINS,
        newValues: { email, roleId: input.roleId, roleName: role.name },
      },
    );

    return {
      id: admin!.id,
      email: admin!.email,
      firstName: admin!.firstName,
      lastName: admin!.lastName,
      roleId: admin!.roleId,
      roleName: role.name,
      status: ADMIN_STATUS.INVITED,
      message: `Invitation sent to ${email}.`,
    };
  }

  /** Re-send without creating a duplicate account (§17). */
  async resend(adminUserId: string, actor: InvitingActor, meta: RequestMeta) {
    const [admin] = await this.repo.findById(adminUserId);
    if (!admin) throw new BadRequestException('Admin not found');
    if (admin.status !== ADMIN_STATUS.INVITED) {
      throw new BadRequestException('This administrator has already activated their account.');
    }
    const [role] = await this.repo.findRole(admin.roleId);

    await this.issueInvitation(admin, role?.name ?? 'admin', actor);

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
        action: AUDIT_ACTIONS.ADMIN_INVITATION_RESENT,
        entityType: 'admin_user',
        entityId: adminUserId,
        targetAdminId: adminUserId,
        module: AUDIT_MODULES.ADMINS,
      },
    );

    return { message: `Invitation re-sent to ${admin.email}.` };
  }

  /**
   * Cancel an invitation. The pending account is disabled rather than deleted
   * so the audit trail keeps referring to a row that still exists.
   */
  async cancel(adminUserId: string, actor: InvitingActor, meta: RequestMeta) {
    const [admin] = await this.repo.findById(adminUserId);
    if (!admin) throw new BadRequestException('Admin not found');
    if (admin.status !== ADMIN_STATUS.INVITED) {
      throw new BadRequestException('Only a pending invitation can be cancelled.');
    }

    await this.securityRepo.revokeInvitationsForAdmin(adminUserId);
    await this.repo.updateAdmin(adminUserId, {
      status: ADMIN_STATUS.DISABLED,
      isActive: false,
    });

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
        action: AUDIT_ACTIONS.ADMIN_INVITATION_CANCELLED,
        entityType: 'admin_user',
        entityId: adminUserId,
        targetAdminId: adminUserId,
        module: AUDIT_MODULES.ADMINS,
      },
    );

    return { message: 'Invitation cancelled.' };
  }

  /** Public: describe an invitation token so the accept page can greet the user. */
  async inspect(token: string) {
    const [invitation] = await this.securityRepo.findPendingInvitationByHash(hashToken(token));
    if (!invitation) {
      throw new BadRequestException('This invitation link is invalid, expired, or already used.');
    }
    const [admin] = await this.repo.findById(invitation.adminUserId);
    if (!admin || admin.status !== ADMIN_STATUS.INVITED) {
      throw new BadRequestException('This invitation link is invalid, expired, or already used.');
    }
    const [role] = await this.repo.findRole(admin.roleId);
    return {
      email: admin.email,
      firstName: admin.firstName,
      lastName: admin.lastName,
      roleName: role?.name ?? 'admin',
      expiresAt: invitation.expiresAt,
    };
  }

  /**
   * Accept an invitation by setting a password.
   *
   * This does NOT sign the user in. The account moves to a state where it can
   * authenticate, and the ordinary login flow then requires the new password
   * and routes them into mandatory 2FA enrolment. Keeping acceptance and
   * sign-in separate means the invitation token alone can never produce a
   * session.
   */
  async accept(token: string, password: string, meta: RequestMeta) {
    const [invitation] = await this.securityRepo.findPendingInvitationByHash(hashToken(token));
    if (!invitation) {
      throw new BadRequestException('This invitation link is invalid, expired, or already used.');
    }

    const [admin] = await this.repo.findById(invitation.adminUserId);
    if (!admin || admin.status !== ADMIN_STATUS.INVITED) {
      throw new BadRequestException('This invitation link is invalid, expired, or already used.');
    }

    const policy = checkAdminPassword(password, {
      email: admin.email,
      firstName: admin.firstName,
      lastName: admin.lastName,
    });
    if (!policy.ok) throw new BadRequestException(policy.errors[0]);

    // Consume first, and only then mutate the account: if two requests race,
    // exactly one wins the compare-and-set and the loser changes nothing.
    const consumed = await this.securityRepo.consumeInvitation(invitation.id);
    if (!consumed) {
      throw new BadRequestException('This invitation link has already been used.');
    }

    await this.repo.updateAdmin(admin.id, {
      passwordHash: hashSync(password, BCRYPT_ROUNDS),
      passwordChangedAt: new Date(),
      // Still owes 2FA enrolment — `active` here only means "may attempt to
      // sign in"; the login flow forces enrolment before issuing a session.
      status: ADMIN_STATUS.ACTIVE,
      twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.REQUIRED,
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    });

    await this.audit.record(
      {
        adminUserId: admin.id,
        email: admin.email,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      },
      {
        action: AUDIT_ACTIONS.ADMIN_INVITATION_ACCEPTED,
        entityType: 'admin_user',
        entityId: admin.id,
        targetAdminId: admin.id,
        module: AUDIT_MODULES.ADMINS,
        newValues: { status: ADMIN_STATUS.ACTIVE },
      },
    );

    return {
      message: 'Password set. Sign in to finish setting up two-factor authentication.',
      email: admin.email,
    };
  }

  /** Pending-invitation summary for the admins list. */
  async pendingInvitationFor(adminUserId: string) {
    const [invitation] = await this.securityRepo.findLatestInvitationForAdmin(adminUserId);
    if (!invitation || invitation.acceptedAt || invitation.revokedAt) return null;
    return {
      invitedAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
      expired: invitation.expiresAt <= new Date(),
    };
  }
}
