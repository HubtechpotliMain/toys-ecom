import { Injectable } from '@nestjs/common';
import { AuthRepository } from '../../auth/auth.repository';
import { AdminAuthRepository } from '../../admin-auth/admin-auth.repository';
import { SESSION_REVOKE_REASONS } from '../../admin-auth/admin-session.service';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';

/**
 * Session gateway — composes auth repositories (same as SessionService).
 * Avoids Security ↔ Session circular imports so Auth can emit security events.
 */
@Injectable()
export class SessionGatewayService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly adminRepo: AdminAuthRepository,
    private readonly audit: SecurityAuditGatewayService,
  ) {}

  listCustomer(userId: string) {
    return this.authRepo.listSessions(userId);
  }

  listAdmin(adminId: string) {
    return this.adminRepo.listSessions(adminId);
  }

  async revokeCustomer(userId: string, sessionId: string, actorId?: string) {
    await this.authRepo.revokeSession(sessionId, userId);
    await this.audit.record({
      eventType: 'session_revoke',
      severity: 'medium',
      actorType: 'admin',
      actorId,
      targetType: 'customer_session',
      targetId: sessionId,
      payload: { userId },
      mirrorAdminAudit: true,
      adminAction: 'session.revoke',
    });
    return { revoked: true, sessionId };
  }

  async revokeAdmin(adminId: string, sessionId: string, actorId?: string) {
    const [s] = await this.adminRepo.findSessionById(sessionId, adminId);
    if (s) await this.adminRepo.revokeSession(s.id, SESSION_REVOKE_REASONS.ADMIN_REVOKED);
    await this.audit.record({
      eventType: 'session_revoke',
      severity: 'high',
      actorType: 'admin',
      actorId,
      targetType: 'admin_session',
      targetId: sessionId,
      payload: { adminId },
      mirrorAdminAudit: true,
      adminAction: 'session.revoke_admin',
    });
    return { revoked: true, sessionId };
  }

  async forceLogoutCustomer(userId: string, actorId?: string) {
    await this.authRepo.revokeAllSessions(userId);
    await this.audit.record({
      eventType: 'session_force_logout',
      severity: 'high',
      actorType: 'admin',
      actorId,
      targetType: 'user',
      targetId: userId,
      mirrorAdminAudit: true,
      adminAction: 'session.force_logout',
    });
    return { revokedAll: true, userId };
  }
}
