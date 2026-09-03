import { Injectable } from '@nestjs/common';
import { AuthRepository } from '../auth/auth.repository';
import { AdminAuthRepository } from '../admin-auth/admin-auth.repository';
import { SESSION_REVOKE_REASONS } from '../admin-auth/admin-session.service';

@Injectable()
export class SessionService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly adminRepo: AdminAuthRepository,
  ) {}

  listCustomerSessions(userId: string) {
    return this.authRepo.listSessions(userId);
  }

  revokeCustomerSession(userId: string, sessionId: string) {
    return this.authRepo.revokeSession(sessionId, userId);
  }

  revokeAllCustomerSessions(userId: string) {
    return this.authRepo.revokeAllSessions(userId);
  }

  listAdminSessions(adminId: string) {
    return this.adminRepo.listSessions(adminId);
  }

  revokeAdminSession(adminId: string, sessionId: string) {
    return this.adminRepo.findSessionById(sessionId, adminId).then(([s]) => {
      if (s) return this.adminRepo.revokeSession(s.id, SESSION_REVOKE_REASONS.ADMIN_REVOKED);
    });
  }
}
