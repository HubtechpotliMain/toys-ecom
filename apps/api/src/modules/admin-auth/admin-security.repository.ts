import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import {
  adminInvitations,
  adminPasswordHistory,
  adminPasswordResets,
  adminRecoveryCodes,
  createDatabase,
} from '@repo/database';
import { DRIZZLE, ADMIN_PASSWORD_HISTORY_LIMIT } from '../../common/constants';

/**
 * Storage for the single-use secrets that back invitations, password recovery
 * and 2FA backup codes.
 *
 * Every one of these is written as a HASH and read back only by hash lookup.
 * There is no method here that returns a usable credential, so a database dump
 * — or an operator with read access — cannot activate an account, reset a
 * password or satisfy a second factor.
 */
@Injectable()
export class AdminSecurityRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  // ─── Invitations ───────────────────────────────────────────────────────────

  createInvitation(data: typeof adminInvitations.$inferInsert) {
    return this.db.insert(adminInvitations).values(data).returning();
  }

  /** Pending = not accepted, not revoked, not expired. */
  findPendingInvitationByHash(tokenHash: string) {
    return this.db
      .select()
      .from(adminInvitations)
      .where(
        and(
          eq(adminInvitations.tokenHash, tokenHash),
          isNull(adminInvitations.acceptedAt),
          isNull(adminInvitations.revokedAt),
          gt(adminInvitations.expiresAt, new Date()),
        ),
      )
      .limit(1);
  }

  findLatestInvitationForAdmin(adminUserId: string) {
    return this.db
      .select()
      .from(adminInvitations)
      .where(eq(adminInvitations.adminUserId, adminUserId))
      .orderBy(desc(adminInvitations.createdAt))
      .limit(1);
  }

  /**
   * Single-use enforcement as a compare-and-set: the `accepted_at IS NULL`
   * predicate means two concurrent acceptances cannot both win, so a token
   * replayed in a race is rejected rather than accepted twice.
   */
  async consumeInvitation(id: string) {
    const rows = await this.db
      .update(adminInvitations)
      .set({ acceptedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(adminInvitations.id, id), isNull(adminInvitations.acceptedAt)))
      .returning();
    return rows[0] ?? null;
  }

  /** Invalidate outstanding invitations — on cancel, or before issuing a new one. */
  revokeInvitationsForAdmin(adminUserId: string) {
    return this.db
      .update(adminInvitations)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(adminInvitations.adminUserId, adminUserId),
          isNull(adminInvitations.acceptedAt),
          isNull(adminInvitations.revokedAt),
        ),
      );
  }

  // ─── Password resets ───────────────────────────────────────────────────────

  createPasswordReset(data: typeof adminPasswordResets.$inferInsert) {
    return this.db.insert(adminPasswordResets).values(data).returning();
  }

  findUsablePasswordResetByHash(tokenHash: string) {
    return this.db
      .select()
      .from(adminPasswordResets)
      .where(
        and(
          eq(adminPasswordResets.tokenHash, tokenHash),
          isNull(adminPasswordResets.usedAt),
          gt(adminPasswordResets.expiresAt, new Date()),
        ),
      )
      .limit(1);
  }

  async consumePasswordReset(id: string) {
    const rows = await this.db
      .update(adminPasswordResets)
      .set({ usedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(adminPasswordResets.id, id), isNull(adminPasswordResets.usedAt)))
      .returning();
    return rows[0] ?? null;
  }

  invalidatePasswordResets(adminUserId: string) {
    return this.db
      .update(adminPasswordResets)
      .set({ usedAt: new Date(), updatedAt: new Date() })
      .where(
        and(eq(adminPasswordResets.adminUserId, adminUserId), isNull(adminPasswordResets.usedAt)),
      );
  }

  /** Reset requests issued recently, for per-account rate limiting. */
  async countRecentResetRequests(adminUserId: string, sinceMs: number): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminPasswordResets)
      .where(
        and(
          eq(adminPasswordResets.adminUserId, adminUserId),
          gt(adminPasswordResets.createdAt, new Date(Date.now() - sinceMs)),
        ),
      );
    return row?.count ?? 0;
  }

  // ─── Recovery codes ────────────────────────────────────────────────────────

  insertRecoveryCodes(rows: (typeof adminRecoveryCodes.$inferInsert)[]) {
    if (!rows.length) return Promise.resolve([]);
    return this.db.insert(adminRecoveryCodes).values(rows).returning();
  }

  listUnusedRecoveryCodes(adminUserId: string) {
    return this.db
      .select()
      .from(adminRecoveryCodes)
      .where(
        and(eq(adminRecoveryCodes.adminUserId, adminUserId), isNull(adminRecoveryCodes.usedAt)),
      );
  }

  async countUnusedRecoveryCodes(adminUserId: string): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminRecoveryCodes)
      .where(
        and(eq(adminRecoveryCodes.adminUserId, adminUserId), isNull(adminRecoveryCodes.usedAt)),
      );
    return row?.count ?? 0;
  }

  /** Compare-and-set again: a code can only ever be spent once, even in a race. */
  async consumeRecoveryCode(id: string) {
    const rows = await this.db
      .update(adminRecoveryCodes)
      .set({ usedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(adminRecoveryCodes.id, id), isNull(adminRecoveryCodes.usedAt)))
      .returning();
    return rows[0] ?? null;
  }

  /** Regeneration invalidates the whole previous set (§14). */
  deleteRecoveryCodes(adminUserId: string) {
    return this.db
      .delete(adminRecoveryCodes)
      .where(eq(adminRecoveryCodes.adminUserId, adminUserId));
  }

  // ─── Password history ──────────────────────────────────────────────────────

  addPasswordHistory(adminUserId: string, passwordHash: string) {
    return this.db.insert(adminPasswordHistory).values({ adminUserId, passwordHash });
  }

  recentPasswordHashes(adminUserId: string, limit = ADMIN_PASSWORD_HISTORY_LIMIT) {
    return this.db
      .select({ passwordHash: adminPasswordHistory.passwordHash })
      .from(adminPasswordHistory)
      .where(eq(adminPasswordHistory.adminUserId, adminUserId))
      .orderBy(desc(adminPasswordHistory.createdAt))
      .limit(limit);
  }

  /** Keep the history table bounded — old hashes are of no further use. */
  async prunePasswordHistory(adminUserId: string, keep = ADMIN_PASSWORD_HISTORY_LIMIT) {
    await this.db.execute(sql`
      DELETE FROM admin_password_history
       WHERE admin_user_id = ${adminUserId}
         AND id NOT IN (
           SELECT id FROM admin_password_history
            WHERE admin_user_id = ${adminUserId}
            ORDER BY created_at DESC
            LIMIT ${keep}
         )
    `);
  }
}
