import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { hashSync } from 'bcryptjs';
import { timingSafeEqual } from 'crypto';
import { ADMIN_STATUS, ADMIN_TWO_FACTOR_STATUS } from '@repo/database';
import { AppConfigService } from '../../config/config.service';
import { AdminAuthRepository } from './admin-auth.repository';
import { RbacRepository } from '../rbac/rbac.repository';
import { AuditService } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES } from '../audit/audit.events';
import { checkAdminPassword } from './admin-password.policy';
import type { RequestMeta } from './admin-auth.service';

const BCRYPT_ROUNDS = 12;

/**
 * One-time creation of the very first Super Admin.
 *
 * This is emphatically NOT registration. Three independent conditions must all
 * hold, and the first of them can only ever be true once in the lifetime of a
 * deployment:
 *
 *   1. **Zero admin accounts exist.** After the first success this endpoint is
 *      permanently inert — including for the account it just created.
 *   2. **`ADMIN_BOOTSTRAP_TOKEN` is configured** on the server. With no token
 *      set the endpoint refuses outright, so a deployment that never intends to
 *      bootstrap over HTTP has nothing exposed.
 *   3. **The caller presents that token**, compared in constant time.
 *
 * The resulting account still owes a mandatory 2FA enrolment: it is created
 * with `two_factor_status = required`, so the very first sign-in is routed into
 * authenticator setup before any session is issued.
 */
@Injectable()
export class AdminBootstrapService {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly repo: AdminAuthRepository,
    private readonly rbacRepo: RbacRepository,
    private readonly audit: AuditService,
  ) {}

  /** Whether bootstrap is still possible — drives the admin login page hint. */
  async status() {
    const hasAdmin = await this.repo.hasAnyAdmin();
    return {
      available: !hasAdmin && Boolean(this.config.adminBootstrapToken),
      alreadyInitialised: hasAdmin,
    };
  }

  private assertToken(provided: string) {
    const expected = this.config.adminBootstrapToken;
    if (!expected) {
      throw new ForbiddenException('Bootstrap is not enabled on this server.');
    }
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Bootstrap token is not valid.');
    }
  }

  async bootstrap(
    input: { email: string; password: string; firstName: string; lastName: string; token: string },
    meta: RequestMeta,
  ) {
    // Ordering matters: check for existing admins BEFORE the token, so that on
    // an initialised system the endpoint reveals nothing about whether a
    // bootstrap token is configured or what it might be.
    if (await this.repo.hasAnyAdmin()) {
      throw new ForbiddenException(
        'This platform already has administrator accounts. Ask a Super Admin to invite you.',
      );
    }
    this.assertToken(input.token);

    const email = input.email.toLowerCase().trim();
    const policy = checkAdminPassword(input.password, {
      email,
      firstName: input.firstName,
      lastName: input.lastName,
    });
    if (!policy.ok) throw new BadRequestException(policy.errors[0]);

    let [role] = await this.repo.findRoleByName('super_admin');
    if (!role) {
      [role] = await this.rbacRepo.createRole({
        name: 'super_admin',
        description: 'Full platform access, admin and role management',
      });
    }
    if (!role) throw new BadRequestException('Unable to provision the super_admin role.');

    const [admin] = await this.repo.createAdmin({
      email,
      passwordHash: hashSync(input.password, BCRYPT_ROUNDS),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      roleId: role.id,
      isActive: true,
      status: ADMIN_STATUS.ACTIVE,
      // Mandatory enrolment applies to the founder too — there is no account
      // anywhere in this system that can sign in with a password alone.
      twoFactorStatus: ADMIN_TWO_FACTOR_STATUS.REQUIRED,
      passwordChangedAt: new Date(),
    });

    await this.audit.record(
      {
        adminUserId: admin!.id,
        email,
        role: 'super_admin',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      },
      {
        action: AUDIT_ACTIONS.ADMIN_CREATED,
        entityType: 'admin_user',
        entityId: admin!.id,
        targetAdminId: admin!.id,
        module: AUDIT_MODULES.ADMINS,
        reason: 'first_super_admin_bootstrap',
        newValues: { email, roleName: 'super_admin', status: ADMIN_STATUS.ACTIVE },
      },
    );

    this.logger.warn(
      `First Super Admin bootstrapped (${email}). Remove ADMIN_BOOTSTRAP_TOKEN from the environment now.`,
    );

    return {
      message:
        'Super Admin created. Sign in to set up two-factor authentication, then remove ADMIN_BOOTSTRAP_TOKEN from your environment.',
      email,
    };
  }
}
