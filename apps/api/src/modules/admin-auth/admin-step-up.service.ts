import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { compareSync } from 'bcryptjs';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminSessionService } from './admin-session.service';
import { AdminTotpService } from './admin-totp.service';
import { AuditService } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES, AUDIT_OUTCOME } from '../audit/audit.events';
import type { RequestMeta } from './admin-auth.service';
import { ADMIN_STEP_UP_TTL_MS } from '../../common/constants';

/**
 * Step-up re-authentication.
 *
 * Borrowed from the pattern Magento has used for years, and the cheapest
 * high-value control available here: before an irreversible or
 * privilege-changing action, prove again that the person at the keyboard is
 * the account holder — not merely that a browser holds a valid session.
 *
 * Freshness is recorded on the DEVICE SESSION row, not in Redis and not in the
 * token. That means it survives a cache flush, works identically across API
 * instances, and — importantly — does not leak to the admin's other devices:
 * stepping up on a laptop does not unlock sensitive actions on a phone.
 */
@Injectable()
export class AdminStepUpService {
  constructor(
    private readonly repo: AdminAuthRepository,
    private readonly sessions: AdminSessionService,
    private readonly totp: AdminTotpService,
    private readonly audit: AuditService,
  ) {}

  async verify(
    adminId: string,
    sessionId: string,
    password: string,
    code: string,
    meta: RequestMeta,
  ) {
    const [admin] = await this.repo.findById(adminId);
    if (!admin) throw new UnauthorizedException('Admin not found');

    const passwordOk = compareSync(password, admin.passwordHash);
    const codeOk = this.totp.verifyCode(admin.totpSecret, code);

    // Both factors are evaluated before branching so that a wrong password and
    // a wrong code cost the same and are reported the same — this endpoint
    // must not become an oracle for which half was correct.
    if (!passwordOk || !codeOk) {
      this.audit.recordSafe(
        {
          adminUserId: admin.id,
          email: admin.email,
          ipAddress: meta.ip,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          sessionId,
        },
        {
          action: AUDIT_ACTIONS.ADMIN_STEP_UP_FAILED,
          entityType: 'admin_user',
          entityId: admin.id,
          module: AUDIT_MODULES.SECURITY,
          outcome: AUDIT_OUTCOME.DENIED,
        },
      );
      throw new UnauthorizedException('Password or authenticator code is not correct.');
    }

    await this.sessions.markStepUp(sessionId);

    this.audit.recordSafe(
      {
        adminUserId: admin.id,
        email: admin.email,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        sessionId,
      },
      {
        action: AUDIT_ACTIONS.ADMIN_STEP_UP_SUCCESS,
        entityType: 'admin_session',
        entityId: sessionId,
        module: AUDIT_MODULES.SECURITY,
      },
    );

    return {
      verified: true,
      expiresAt: new Date(Date.now() + ADMIN_STEP_UP_TTL_MS),
      validForSeconds: Math.floor(ADMIN_STEP_UP_TTL_MS / 1000),
    };
  }

  status(stepUpVerifiedAt: Date | null) {
    const fresh = AdminSessionService.hasFreshStepUp(stepUpVerifiedAt);
    return {
      verified: fresh,
      expiresAt: fresh && stepUpVerifiedAt
        ? new Date(stepUpVerifiedAt.getTime() + ADMIN_STEP_UP_TTL_MS)
        : null,
    };
  }

  /** Assertion for services that need the check outside the HTTP guard layer. */
  assertFresh(stepUpVerifiedAt: Date | null | undefined) {
    if (!AdminSessionService.hasFreshStepUp(stepUpVerifiedAt)) {
      // `error` is the key HttpExceptionFilter maps onto `error.code`.
      throw new BadRequestException({
        error: 'STEP_UP_REQUIRED',
        message: 'Confirm your password and authenticator code to continue.',
      });
    }
  }
}
