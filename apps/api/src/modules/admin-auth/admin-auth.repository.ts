import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, ne, or, sql } from 'drizzle-orm';
import {
  adminLoginHistory,
  adminRoles,
  adminSessions,
  adminUsers,
  createDatabase,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AdminAuthRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  // ─── Admin accounts ────────────────────────────────────────────────────────

  findByEmail(email: string) {
    return this.db
      .select()
      .from(adminUsers)
      .where(and(eq(adminUsers.email, email.toLowerCase()), isNull(adminUsers.deletedAt)))
      .limit(1);
  }

  findById(id: string) {
    return this.db
      .select()
      .from(adminUsers)
      .where(and(eq(adminUsers.id, id), isNull(adminUsers.deletedAt)))
      .limit(1);
  }

  findRole(id: string) {
    return this.db.select().from(adminRoles).where(eq(adminRoles.id, id)).limit(1);
  }

  findRoleByName(name: string) {
    return this.db.select().from(adminRoles).where(eq(adminRoles.name, name)).limit(1);
  }

  /**
   * How many super admins remain enabled. Used to refuse the last one being
   * disabled, demoted or deleted — the administrative system must always
   * retain a recovery path (§16).
   */
  async countActiveSuperAdmins(excludeAdminId?: string): Promise<number> {
    const conds = [
      eq(adminRoles.name, 'super_admin'),
      eq(adminUsers.status, 'active'),
      isNull(adminUsers.deletedAt),
    ];
    if (excludeAdminId) conds.push(ne(adminUsers.id, excludeAdminId));
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(and(...conds));
    return row?.count ?? 0;
  }

  /** True when no admin account exists at all — the bootstrap precondition. */
  async hasAnyAdmin(): Promise<boolean> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminUsers)
      .where(isNull(adminUsers.deletedAt));
    return (row?.count ?? 0) > 0;
  }

  updateLastLogin(id: string) {
    return this.db
      .update(adminUsers)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(adminUsers.id, id));
  }

  updateAdmin(id: string, data: Partial<typeof adminUsers.$inferInsert>) {
    return this.db
      .update(adminUsers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(adminUsers.id, id))
      .returning();
  }

  createAdmin(data: typeof adminUsers.$inferInsert) {
    return this.db.insert(adminUsers).values(data).returning();
  }

  /**
   * Invalidate every access token already issued to this admin by advancing
   * `security_version`. Tokens carry the version they were minted with, so the
   * next request from a stale token is rejected — this is what stops a
   * long-lived session from preserving old privileges (§35).
   */
  bumpSecurityVersion(id: string) {
    return this.db
      .update(adminUsers)
      .set({ securityVersion: sql`${adminUsers.securityVersion} + 1`, updatedAt: new Date() })
      .where(eq(adminUsers.id, id))
      .returning({ securityVersion: adminUsers.securityVersion });
  }

  logLogin(data: typeof adminLoginHistory.$inferInsert) {
    return this.db.insert(adminLoginHistory).values(data);
  }

  // ─── Device sessions ───────────────────────────────────────────────────────

  createSession(data: typeof adminSessions.$inferInsert) {
    return this.db.insert(adminSessions).values(data).returning();
  }

  findSessionByHash(hash: string) {
    return this.db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.tokenHash, hash))
      .limit(1);
  }

  /**
   * Look a session up by its CURRENT credential only. Used by the request guard,
   * where accepting a rotated-away token would widen the replay window on every
   * authenticated call.
   */
  findActiveSessionByHash(hash: string) {
    return this.db
      .select()
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.tokenHash, hash),
          isNull(adminSessions.revokedAt),
          gt(adminSessions.expiresAt, new Date()),
        ),
      )
      .limit(1);
  }

  /**
   * Session plus the account state the guard needs, in ONE query.
   *
   * The guard runs on every authenticated admin request and must check three
   * things: the session is live, the account is still active, and the token's
   * `security_version` is current. Fetching the session and then the admin
   * separately doubled the per-request round trips for no benefit — this joins
   * them and returns only the columns the guard actually reads.
   */
  findActiveSessionWithAdmin(hash: string) {
    return this.db
      .select({
        sessionId: adminSessions.id,
        adminUserId: adminSessions.adminUserId,
        stepUpVerifiedAt: adminSessions.stepUpVerifiedAt,
        mfaVerifiedAt: adminSessions.mfaVerifiedAt,
        adminStatus: adminUsers.status,
        securityVersion: adminUsers.securityVersion,
        deletedAt: adminUsers.deletedAt,
      })
      .from(adminSessions)
      .innerJoin(adminUsers, eq(adminSessions.adminUserId, adminUsers.id))
      .where(
        and(
          eq(adminSessions.tokenHash, hash),
          isNull(adminSessions.revokedAt),
          gt(adminSessions.expiresAt, new Date()),
        ),
      )
      .limit(1);
  }

  /**
   * Look a session up by its current OR immediately-previous credential.
   *
   * Only the refresh path uses this. Once the 15-minute access token expires, a
   * single page load fires several API calls that all attempt a refresh with
   * the same cookie; the losers of that race present a token that has just been
   * rotated away. Those siblings are legitimate. The caller decides whether the
   * match is a benign concurrent replay (inside the grace window) or genuine
   * token theft (outside it) — see `AdminSessionService.rotate`.
   */
  findSessionByCurrentOrPreviousHash(hash: string) {
    return this.db
      .select()
      .from(adminSessions)
      .where(or(eq(adminSessions.tokenHash, hash), eq(adminSessions.prevTokenHash, hash)))
      .limit(1);
  }

  /**
   * Atomically swap in a new credential. The `token_hash = expected` predicate
   * makes this a compare-and-set: if a concurrent request rotated first, zero
   * rows are updated and the caller can tell a race from a replay.
   */
  async rotateSessionToken(
    sessionId: string,
    expectedCurrentHash: string,
    nextHash: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const rows = await this.db
      .update(adminSessions)
      .set({
        tokenHash: nextHash,
        prevTokenHash: expectedCurrentHash,
        rotatedAt: new Date(),
        lastActivityAt: new Date(),
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(adminSessions.id, sessionId),
          eq(adminSessions.tokenHash, expectedCurrentHash),
          isNull(adminSessions.revokedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  // ─── Confirmed rotation (current → pending → previous) ─────────────────────

  /**
   * Look a session up by ANY credential that may legitimately still be in a
   * browser: the current one, the issued-but-unseen successor, or the one just
   * retired. The caller decides what each match means; see
   * `AdminSessionService.authenticate` and `rotate`.
   */
  findSessionByAnyHash(hash: string) {
    return this.db
      .select()
      .from(adminSessions)
      .where(
        or(
          eq(adminSessions.tokenHash, hash),
          eq(adminSessions.nextTokenHash, hash),
          eq(adminSessions.prevTokenHash, hash),
        ),
      )
      .limit(1);
  }

  /**
   * The same lookup joined to the account state the request guard needs, so
   * authenticating a request still costs ONE query.
   */
  findSessionWithAdminByAnyHash(hash: string) {
    return this.db
      .select({
        session: adminSessions,
        adminStatus: adminUsers.status,
        securityVersion: adminUsers.securityVersion,
        deletedAt: adminUsers.deletedAt,
      })
      .from(adminSessions)
      .innerJoin(adminUsers, eq(adminSessions.adminUserId, adminUsers.id))
      .where(
        or(
          eq(adminSessions.tokenHash, hash),
          eq(adminSessions.nextTokenHash, hash),
          eq(adminSessions.prevTokenHash, hash),
        ),
      )
      .limit(1);
  }

  /**
   * Park a successor credential WITHOUT retiring the current one.
   *
   * Compare-and-set on both the current hash and the pending hash the caller
   * read, so two refreshes racing on the same row cannot each believe they
   * issued the successor.
   */
  async issuePendingToken(
    sessionId: string,
    expectedCurrentHash: string,
    expectedPendingHash: string | null,
    pendingHash: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const rows = await this.db
      .update(adminSessions)
      .set({
        nextTokenHash: pendingHash,
        nextIssuedAt: new Date(),
        lastActivityAt: new Date(),
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(adminSessions.id, sessionId),
          eq(adminSessions.tokenHash, expectedCurrentHash),
          expectedPendingHash === null
            ? isNull(adminSessions.nextTokenHash)
            : eq(adminSessions.nextTokenHash, expectedPendingHash),
          isNull(adminSessions.revokedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  /**
   * The browser presented the successor, proving it received it: make it the
   * current credential and demote the old one to `prev_token_hash`.
   *
   * Postgres evaluates every SET expression against the row as it was before
   * the update, so `prev_token_hash` receives the outgoing `token_hash`.
   */
  async promotePendingToken(sessionId: string, pendingHash: string) {
    const rows = await this.db
      .update(adminSessions)
      .set({
        prevTokenHash: sql`${adminSessions.tokenHash}`,
        tokenHash: pendingHash,
        nextTokenHash: null,
        nextIssuedAt: null,
        rotatedAt: new Date(),
        lastActivityAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(adminSessions.id, sessionId),
          eq(adminSessions.nextTokenHash, pendingHash),
          isNull(adminSessions.revokedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  touchSession(sessionId: string) {
    return this.db
      .update(adminSessions)
      .set({ lastActivityAt: new Date() })
      .where(eq(adminSessions.id, sessionId));
  }

  markStepUp(sessionId: string) {
    return this.db
      .update(adminSessions)
      .set({ stepUpVerifiedAt: new Date(), updatedAt: new Date() })
      .where(eq(adminSessions.id, sessionId));
  }

  findSessionById(id: string, adminUserId: string) {
    return this.db
      .select()
      .from(adminSessions)
      .where(and(eq(adminSessions.id, id), eq(adminSessions.adminUserId, adminUserId)))
      .limit(1);
  }

  findSessionByIdAnyOwner(id: string) {
    return this.db.select().from(adminSessions).where(eq(adminSessions.id, id)).limit(1);
  }

  revokeSession(id: string, reason: string) {
    return this.db
      .update(adminSessions)
      .set({ revokedAt: new Date(), revokeReason: reason.slice(0, 64), updatedAt: new Date() })
      .where(and(eq(adminSessions.id, id), isNull(adminSessions.revokedAt)));
  }

  /** Revoke every live session for an admin, optionally sparing the current one. */
  revokeAllSessions(adminUserId: string, reason: string, exceptSessionId?: string) {
    const conds = [eq(adminSessions.adminUserId, adminUserId), isNull(adminSessions.revokedAt)];
    if (exceptSessionId) conds.push(ne(adminSessions.id, exceptSessionId));
    return this.db
      .update(adminSessions)
      .set({ revokedAt: new Date(), revokeReason: reason.slice(0, 64), updatedAt: new Date() })
      .where(and(...conds));
  }

  listSessions(adminUserId: string) {
    return this.db
      .select()
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.adminUserId, adminUserId),
          isNull(adminSessions.revokedAt),
          gt(adminSessions.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(adminSessions.lastActivityAt));
  }

  async countActiveSessions(adminUserId: string): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.adminUserId, adminUserId),
          isNull(adminSessions.revokedAt),
          gt(adminSessions.expiresAt, new Date()),
        ),
      );
    return row?.count ?? 0;
  }

  /**
   * Whether this admin has ever signed in from a device that looks like this
   * one. Used only to decide if a "new sign-in" email is worth sending; it is
   * never an authentication input.
   */
  async hasSeenDevice(adminUserId: string, clientName: string, clientOs: string): Promise<boolean> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.adminUserId, adminUserId),
          eq(adminSessions.clientName, clientName),
          eq(adminSessions.clientOs, clientOs),
        ),
      );
    return (row?.count ?? 0) > 0;
  }
}
