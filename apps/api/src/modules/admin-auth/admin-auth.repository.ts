import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { adminRoles, adminSessions, adminUsers, createDatabase } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AdminAuthRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByEmail(email: string) {
    return this.db.select().from(adminUsers).where(and(eq(adminUsers.email, email.toLowerCase()), isNull(adminUsers.deletedAt))).limit(1);
  }

  findById(id: string) {
    return this.db.select().from(adminUsers).where(and(eq(adminUsers.id, id), isNull(adminUsers.deletedAt))).limit(1);
  }

  findRole(id: string) {
    return this.db.select().from(adminRoles).where(eq(adminRoles.id, id)).limit(1);
  }

  createSession(data: typeof adminSessions.$inferInsert) {
    return this.db.insert(adminSessions).values(data).returning();
  }

  findSessionByHash(hash: string) {
    return this.db.select().from(adminSessions).where(and(eq(adminSessions.tokenHash, hash), isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, new Date()))).limit(1);
  }

  revokeSession(id: string) {
    return this.db.update(adminSessions).set({ revokedAt: new Date() }).where(eq(adminSessions.id, id));
  }

  revokeAllSessions(adminUserId: string) {
    return this.db.update(adminSessions).set({ revokedAt: new Date() }).where(and(eq(adminSessions.adminUserId, adminUserId), isNull(adminSessions.revokedAt)));
  }

  listSessions(adminUserId: string) {
    return this.db.select().from(adminSessions).where(and(eq(adminSessions.adminUserId, adminUserId), isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, new Date()))).orderBy(desc(adminSessions.createdAt));
  }

  updateLastLogin(id: string) {
    return this.db.update(adminUsers).set({ lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(adminUsers.id, id));
  }
}

