import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { compareSync, hashSync } from 'bcryptjs';
import { hashToken, generateSecureToken } from '@repo/utils';
import { AdminAuthRepository } from './admin-auth.repository';
import { TokenService } from '../auth/auth.helpers';
import { RbacService } from '../rbac/rbac.service';
import { ADMIN_SESSION_TTL_MS, LOCKOUT_DURATION_MS, MAX_LOGIN_ATTEMPTS } from '../../common/constants';

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly repo: AdminAuthRepository,
    private readonly tokens: TokenService,
    private readonly rbac: RbacService,
  ) {}

  private isLocked(lockedUntil: Date | null | undefined) {
    return lockedUntil != null && lockedUntil > new Date();
  }

  async login(email: string, password: string, meta: { ip?: string; userAgent?: string }) {
    const [admin] = await this.repo.findByEmail(email);
    if (!admin?.isActive) {
      await this.repo.logLogin({
        email: email.toLowerCase(),
        success: false,
        failureReason: 'invalid_credentials',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (this.isLocked(admin.lockedUntil)) {
      throw new ForbiddenException('Account temporarily locked. Try again later.');
    }

    const valid = compareSync(password, admin.passwordHash);
    if (!valid) {
      const attempts = (admin.failedLoginAttempts ?? 0) + 1;
      const updates: { failedLoginAttempts: number; lockedUntil?: Date } = {
        failedLoginAttempts: attempts,
      };
      if (attempts >= MAX_LOGIN_ATTEMPTS) {
        updates.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
      }
      await this.repo.updateAdmin(admin.id, updates);
      await this.repo.logLogin({
        adminUserId: admin.id,
        email: admin.email,
        success: false,
        failureReason: 'invalid_credentials',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.repo.updateAdmin(admin.id, { failedLoginAttempts: 0, lockedUntil: null });

    const [role] = await this.repo.findRole(admin.roleId);
    const permissions = await this.rbac.getAdminPermissions(admin.id);
    const issued = await this.tokens.issueAdminToken({
      id: admin.id,
      email: admin.email,
      role: role?.name ?? 'admin',
    });
    const sessionToken = generateSecureToken(48);
    const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);
    await this.repo.createSession({
      adminUserId: admin.id,
      tokenHash: hashToken(sessionToken),
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      expiresAt,
    });
    await this.repo.updateLastLogin(admin.id);
    await this.repo.logLogin({
      adminUserId: admin.id,
      email: admin.email,
      success: true,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      admin: {
        id: admin.id,
        email: admin.email,
        firstName: admin.firstName,
        lastName: admin.lastName,
        role: role?.name ?? 'admin',
        permissions,
      },
      tokens: {
        accessToken: issued.accessToken,
        sessionToken,
        expiresIn: issued.expiresIn,
      },
      sessionTtlMs: ADMIN_SESSION_TTL_MS,
    };
  }

  async me(adminId: string) {
    const [admin] = await this.repo.findById(adminId);
    if (!admin) throw new UnauthorizedException('Admin not found');
    const [role] = await this.repo.findRole(admin.roleId);
    const permissions = await this.rbac.getAdminPermissions(admin.id);
    return {
      id: admin.id,
      email: admin.email,
      firstName: admin.firstName,
      lastName: admin.lastName,
      role: role?.name ?? 'admin',
      permissions,
    };
  }

  async refresh(sessionToken: string) {
    const [session] = await this.repo.findActiveSessionByHash(hashToken(sessionToken));
    if (!session) throw new UnauthorizedException('Admin session expired or revoked');

    const [admin] = await this.repo.findById(session.adminUserId);
    if (!admin?.isActive) throw new UnauthorizedException('Admin not found');

    const [role] = await this.repo.findRole(admin.roleId);
    const issued = await this.tokens.issueAdminToken({
      id: admin.id,
      email: admin.email,
      role: role?.name ?? 'admin',
    });

    return {
      tokens: {
        accessToken: issued.accessToken,
        expiresIn: issued.expiresIn,
      },
    };
  }

  async logoutBySessionToken(sessionToken: string) {
    const [session] = await this.repo.findSessionByHash(hashToken(sessionToken));
    if (!session) return { ok: true };
    // Revoke regardless of expiry so cookie-based logout always works.
    await this.repo.revokeSession(session.id);
    return { ok: true };
  }

  async changePassword(adminId: string, currentPassword: string, newPassword: string) {
    const [admin] = await this.repo.findById(adminId);
    if (!admin) throw new UnauthorizedException('Admin not found');
    if (!compareSync(currentPassword, admin.passwordHash)) {
      throw new BadRequestException('Current password is incorrect');
    }
    await this.repo.updateAdmin(adminId, { passwordHash: hashSync(newPassword, 12) });
    await this.repo.revokeAllSessions(adminId);
    return { message: 'Password changed successfully' };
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

  async revokeSession(adminId: string, sessionId: string) {
    const [session] = await this.repo.findSessionById(sessionId, adminId);
    if (!session) throw new BadRequestException('Session not found');
    await this.repo.revokeSession(session.id);
    return { message: 'Session revoked' };
  }

  async listSessions(adminId: string) {
    const sessions = await this.repo.listSessions(adminId);
    return sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
    }));
  }

  async validateSession(sessionToken: string) {
    const [session] = await this.repo.findActiveSessionByHash(hashToken(sessionToken));
    return session ?? null;
  }
}
