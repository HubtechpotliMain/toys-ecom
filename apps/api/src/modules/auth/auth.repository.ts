import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import {
  createDatabase,
  deviceHistory,
  emailVerificationTokens,
  loginHistory,
  otpCodes,
  passwordResetTokens,
  permissions,
  refreshTokens,
  rolePermissions,
  roles,
  sessions,
  users,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AuthRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  findUserByEmail(email: string) {
    return this.db
      .select()
      .from(users)
      .where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt)))
      .limit(1);
  }

  findUserById(id: string) {
    return this.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);
  }

  findRoleByName(name: string) {
    return this.db.select().from(roles).where(eq(roles.name, name)).limit(1);
  }

  findRoleById(id: string) {
    return this.db.select().from(roles).where(eq(roles.id, id)).limit(1);
  }

  createUser(data: typeof users.$inferInsert) {
    return this.db.insert(users).values(data).returning();
  }

  updateUser(id: string, data: Partial<typeof users.$inferInsert>) {
    return this.db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
  }

  createRefreshToken(data: typeof refreshTokens.$inferInsert) {
    return this.db.insert(refreshTokens).values(data).returning();
  }

  findRefreshTokenByHash(hash: string) {
    return this.db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, hash)).limit(1);
  }

  findActiveRefreshTokenByHash(hash: string) {
    return this.db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, hash),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);
  }

  revokeRefreshToken(id: string) {
    return this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.id, id));
  }

  revokeAllUserTokens(userId: string) {
    return this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  createSession(data: typeof sessions.$inferInsert) {
    return this.db.insert(sessions).values(data).returning();
  }

  listSessions(userId: string) {
    return this.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(sessions.lastActiveAt));
  }

  revokeSession(id: string, userId: string) {
    return this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.id, id), eq(sessions.userId, userId)));
  }

  revokeAllSessions(userId: string) {
    return this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }

  createOtp(data: typeof otpCodes.$inferInsert) {
    return this.db.insert(otpCodes).values(data).returning();
  }

  findValidOtp(identifier: string, type: string) {
    return this.db
      .select()
      .from(otpCodes)
      .where(
        and(
          eq(otpCodes.identifier, identifier),
          eq(otpCodes.type, type),
          isNull(otpCodes.verifiedAt),
          gt(otpCodes.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(otpCodes.createdAt))
      .limit(1);
  }

  markOtpVerified(id: string) {
    return this.db.update(otpCodes).set({ verifiedAt: new Date() }).where(eq(otpCodes.id, id));
  }

  incrementOtpAttempts(id: string, attempts: string) {
    return this.db.update(otpCodes).set({ attempts }).where(eq(otpCodes.id, id));
  }

  logLogin(data: typeof loginHistory.$inferInsert) {
    return this.db.insert(loginHistory).values(data);
  }

  getRecentLogins(userId: string, limit = 5) {
    return this.db
      .select()
      .from(loginHistory)
      .where(and(eq(loginHistory.userId, userId), eq(loginHistory.success, true)))
      .orderBy(desc(loginHistory.createdAt))
      .limit(limit);
  }

  upsertDeviceHistory(data: typeof deviceHistory.$inferInsert) {
    return this.db.insert(deviceHistory).values(data).returning();
  }

  createPasswordResetToken(data: typeof passwordResetTokens.$inferInsert) {
    return this.db.insert(passwordResetTokens).values(data).returning();
  }

  findPasswordResetToken(hash: string) {
    return this.db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, hash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);
  }

  markPasswordResetUsed(id: string) {
    return this.db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, id));
  }

  createEmailVerificationToken(data: typeof emailVerificationTokens.$inferInsert) {
    return this.db.insert(emailVerificationTokens).values(data).returning();
  }

  findEmailVerificationToken(hash: string) {
    return this.db
      .select()
      .from(emailVerificationTokens)
      .where(
        and(
          eq(emailVerificationTokens.tokenHash, hash),
          isNull(emailVerificationTokens.verifiedAt),
          gt(emailVerificationTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);
  }

  markEmailVerificationUsed(id: string) {
    return this.db
      .update(emailVerificationTokens)
      .set({ verifiedAt: new Date() })
      .where(eq(emailVerificationTokens.id, id));
  }

  getUserPermissions(userId: string) {
    return this.db
      .select({ name: permissions.name })
      .from(users)
      .innerJoin(rolePermissions, eq(users.roleId, rolePermissions.roleId))
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(users.id, userId));
  }
}
