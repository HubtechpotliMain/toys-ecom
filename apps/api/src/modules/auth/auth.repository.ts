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
    return this.db.select().from(users).where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt))).limit(1);
  }

  findUserByPhone(phone: string) {
    return this.db.select().from(users).where(and(eq(users.phone, phone), isNull(users.deletedAt))).limit(1);
  }

  findUserById(id: string) {
    return this.db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  }

  findRoleByName(name: string) {
    return this.db.select().from(roles).where(eq(roles.name, name)).limit(1);
  }

  findRoleById(id: string) {
    return this.db.select().from(roles).where(eq(roles.id, id)).limit(1);
  }

  createUser(data: Partial<typeof users.$inferInsert>) {
    return this.db.insert(users).values(data as typeof users.$inferInsert).returning();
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

  /**
   * Consume a token as part of a normal refresh rotation.
   *
   * Distinct from revokeRefreshToken(): stamping `rotatedAt` is what marks
   * this as a rotation rather than a revocation, so a concurrent replay can
   * be told apart from genuine token reuse (see AuthService.refresh).
   *
   * The `isNull(revokedAt)` predicate makes this a compare-and-set: with N
   * parallel refreshes carrying the same cookie, exactly ONE update matches a
   * still-live row. The winner rotates; the losers see rowCount 0 and take the
   * replay path instead of each minting their own chain.
   */
  async consumeRefreshTokenForRotation(id: string): Promise<boolean> {
    const now = new Date();
    const rows = await this.db
      .update(refreshTokens)
      .set({ revokedAt: now, rotatedAt: now })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return rows.length > 0;
  }

  /** Revoke exactly one session row — used by single-device logout. */
  revokeSessionByRefreshTokenId(userId: string, refreshTokenId: string) {
    return this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(sessions.userId, userId),
          eq(sessions.refreshTokenId, refreshTokenId),
          isNull(sessions.revokedAt),
        ),
      );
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

  findSessionByRefreshTokenId(refreshTokenId: string) {
    return this.db
      .select()
      .from(sessions)
      .where(eq(sessions.refreshTokenId, refreshTokenId))
      .limit(1);
  }

  findSessionById(id: string) {
    return this.db.select().from(sessions).where(eq(sessions.id, id)).limit(1);
  }

  /**
   * Re-point an existing session at the refresh token that just replaced its
   * previous one, and extend it. Rotation used to INSERT a brand-new session
   * row on every silent refresh — roughly one per device every 15 minutes —
   * so /auth/sessions listed hundreds of phantom "devices" and per-device
   * logout had nothing stable to target.
   */
  touchSession(id: string, data: { refreshTokenId: string; expiresAt: Date }) {
    return this.db
      .update(sessions)
      .set({ refreshTokenId: data.refreshTokenId, expiresAt: data.expiresAt, lastActiveAt: new Date() })
      .where(eq(sessions.id, id));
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

  consumeOtp(id: string) {
    return this.db.update(otpCodes).set({ consumedAt: new Date() as any, verifiedAt: new Date() }).where(eq(otpCodes.id, id));
  }

  incrementOtpAttempts(id: string, attempts: number) {
    return this.db.update(otpCodes).set({ attempts }).where(eq(otpCodes.id, id));
  }

  revokePendingOtps(identifier: string, type: string) {
    return this.db
      .update(otpCodes)
      .set({ consumedAt: new Date() as any })
      .where(and(
        eq(otpCodes.identifier, identifier),
        eq(otpCodes.type, type),
        isNull(otpCodes.consumedAt),
      ));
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
