import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(__dirname, '..', 'src', 'modules');

function write(rel, content) {
  const file = path.join(src, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content.trimStart() + '\n');
  return file;
}

const created = [];

// Auth repository
created.push(write('auth/auth.repository.ts', `
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import {
  createDatabase, loginHistory, otpCodes, refreshTokens, roles, sessions, users,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AuthRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findUserByEmail(email: string) {
    return this.db.select().from(users).where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt))).limit(1);
  }

  findUserById(id: string) {
    return this.db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  }

  findRoleByName(name: string) {
    return this.db.select().from(roles).where(eq(roles.name, name)).limit(1);
  }

  createUser(data: typeof users.$inferInsert) {
    return this.db.insert(users).values(data).returning();
  }

  updateUser(id: string, data: Partial<typeof users.$inferInsert>) {
    return this.db.update(users).set({ ...data, updatedAt: new Date() }).where(eq(users.id, id)).returning();
  }

  createRefreshToken(data: typeof refreshTokens.$inferInsert) {
    return this.db.insert(refreshTokens).values(data).returning();
  }

  findRefreshTokenByHash(hash: string) {
    return this.db.select().from(refreshTokens).where(and(eq(refreshTokens.tokenHash, hash), isNull(refreshTokens.revokedAt), gt(refreshTokens.expiresAt, new Date()))).limit(1);
  }

  revokeRefreshToken(id: string) {
    return this.db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.id, id));
  }

  revokeAllUserTokens(userId: string) {
    return this.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  createSession(data: typeof sessions.$inferInsert) {
    return this.db.insert(sessions).values(data).returning();
  }

  listSessions(userId: string) {
    return this.db.select().from(sessions).where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.lastActiveAt));
  }

  revokeSession(id: string, userId: string) {
    return this.db.delete(sessions).where(and(eq(sessions.id, id), eq(sessions.userId, userId)));
  }

  createOtp(data: typeof otpCodes.$inferInsert) {
    return this.db.insert(otpCodes).values(data).returning();
  }

  findValidOtp(identifier: string, type: string) {
    return this.db.select().from(otpCodes).where(and(eq(otpCodes.identifier, identifier), eq(otpCodes.type, type), isNull(otpCodes.verifiedAt), gt(otpCodes.expiresAt, new Date()))).orderBy(desc(otpCodes.createdAt)).limit(1);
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
}
`));

console.log('Generated', created.length, 'files');
console.log(created.join('\\n'));
