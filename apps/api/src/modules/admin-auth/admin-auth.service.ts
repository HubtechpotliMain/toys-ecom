import { Injectable, UnauthorizedException } from '@nestjs/common';
import { compareSync } from 'bcryptjs';
import { hashToken, generateSecureToken } from '@repo/utils';
import { AdminAuthRepository } from './admin-auth.repository';
import { TokenService } from '../auth/auth.helpers';
import { RbacService } from '../rbac/rbac.service';

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly repo: AdminAuthRepository,
    private readonly tokens: TokenService,
    private readonly rbac: RbacService,
  ) {}

  async login(email: string, password: string, meta: { ip?: string; userAgent?: string }) {
    const [admin] = await this.repo.findByEmail(email);
    if (!admin?.isActive) throw new UnauthorizedException('Invalid credentials');
    const valid = compareSync(password, admin.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    const [role] = await this.repo.findRole(admin.roleId);
    const permissions = await this.rbac.getAdminPermissions(admin.id);
    const issued = await this.tokens.issueAdminToken({ id: admin.id, email: admin.email, role: role?.name ?? 'admin' });
    const sessionToken = generateSecureToken(48);
    const expiresAt = new Date(Date.now() + 8 * 3600000);
    await this.repo.createSession({ adminUserId: admin.id, tokenHash: hashToken(sessionToken), ipAddress: meta.ip, userAgent: meta.userAgent, expiresAt });
    await this.repo.updateLastLogin(admin.id);

    return {
      admin: { id: admin.id, email: admin.email, firstName: admin.firstName, lastName: admin.lastName, permissions },
      tokens: { accessToken: issued.accessToken, sessionToken, expiresIn: issued.expiresIn },
    };
  }

  async logout(adminId: string, sessionToken?: string) {
    if (sessionToken) {
      const [s] = await this.repo.findSessionByHash(hashToken(sessionToken));
      if (s) await this.repo.revokeSession(s.id);
    } else {
      await this.repo.revokeAllSessions(adminId);
    }
    return { message: 'Logged out' };
  }

  async listSessions(adminId: string) {
    const sessions = await this.repo.listSessions(adminId);
    return sessions.map((s) => ({ id: s.id, ipAddress: s.ipAddress, userAgent: s.userAgent, expiresAt: s.expiresAt, createdAt: s.createdAt }));
  }
}

