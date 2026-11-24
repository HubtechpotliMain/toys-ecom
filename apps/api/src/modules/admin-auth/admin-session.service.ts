import { Injectable, Logger } from '@nestjs/common';
import { generateSecureToken, hashToken } from '@repo/utils';
import type { adminSessions } from '@repo/database';
import { AdminAuthRepository } from './admin-auth.repository';
import { parseClient } from './admin-device.util';
import { ADMIN_STEP_UP_TTL_MS } from '../../common/constants';
import {
  getAdminSessionPolicy,
  sessionEndOfLife,
  sessionValidUntil,
  type AdminSessionPolicy,
} from './admin-session.policy';

export type AdminSessionRow = typeof adminSessions.$inferSelect;

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export interface IssuedSession {
  sessionId: string;
  /** Raw token — goes into the HttpOnly cookie and is never persisted. */
  sessionToken: string;
  /** When the session ends if it is never used again (cookie lifetime). */
  expiresAt: Date;
  ttlMs: number;
  deviceLabel: string;
  isNewDevice: boolean;
}

export type SessionRejection = 'unknown' | 'expired' | 'idle' | 'revoked' | 'reuse_detected';

export type RotationOutcome =
  | {
      status: 'rotated';
      sessionId: string;
      adminUserId: string;
      sessionToken: string;
      /** Cookie lifetime: the earlier of the absolute ceiling and the idle window. */
      expiresAt: Date;
    }
  | { status: 'replayed'; sessionId: string; adminUserId: string }
  | { status: 'expired'; reason: 'absolute' | 'idle' }
  | { status: 'revoked'; reuseDetected: boolean; sessionId?: string; adminUserId?: string }
  | { status: 'unknown' };

export type AuthenticationOutcome =
  | { status: 'ok'; session: AdminSessionRow }
  | { status: 'rejected'; reason: SessionRejection };

/** What a presented credential turned out to be for the session that owns it. */
type Settled =
  | { kind: 'live'; session: AdminSessionRow; via: 'current' | 'previous' }
  | { kind: 'dead'; reason: SessionRejection; session?: AdminSessionRow };

export const SESSION_REVOKE_REASONS = {
  LOGOUT: 'logout',
  LOGOUT_OTHERS: 'logout_other_devices',
  PASSWORD_CHANGED: 'password_changed',
  PASSWORD_RESET: 'password_reset',
  TWO_FACTOR_RESET: 'two_factor_reset',
  ACCOUNT_DISABLED: 'account_disabled',
  ROLE_CHANGED: 'role_changed',
  ADMIN_REVOKED: 'revoked_by_super_admin',
  TOKEN_REPLAY: 'token_replay_detected',
  SELF_REVOKED: 'revoked_by_owner',
} as const;

/**
 * Admin device sessions.
 *
 * ## Why a session row rather than a long JWT
 *
 * The ACCESS TOKEN stays at 15 minutes. A ROW in `admin_sessions` represents
 * one browser, an opaque random token in an HttpOnly cookie points at it, and
 * `AdminAuthGuard` re-reads the row on every request, so revocation is
 * immediate and server-enforced. Every sign-in INSERTs a new row: there is no
 * shared credential, so one device signing out never affects another.
 *
 * ## Lifetime
 *
 * Two independent bounds, both enforced here and never by the cookie expiry
 * (see `admin-session.policy.ts`): an absolute ceiling from sign-in, and an
 * idle window that slides forward each time the session is refreshed.
 *
 * ## Confirmed rotation
 *
 * Every refresh issues a new credential, but the old one is not retired until
 * the browser proves it received the new one:
 *
 *   current --refresh--> current + pending --browser presents pending-->
 *   previous + current
 *
 * The earlier design retired the old credential the instant the server
 * answered. A refresh response that never reached the browser (the API
 * restarting during a deploy, a dropped connection, a tab closed mid-request)
 * left the browser holding a retired token; a minute later that token was
 * treated as theft and the administrator was signed out. Now the browser's
 * token keeps working until its successor is actually used.
 *
 * Reuse detection is unchanged in strength. Once the successor has been used,
 * the retired token is tolerated only for `rotationGraceMs` (requests already
 * in flight). Presenting it later means two parties hold credentials for the
 * same session, and that one session is revoked. Nothing else is touched:
 * other devices and other staff stay signed in.
 */
@Injectable()
export class AdminSessionService {
  private readonly logger = new Logger(AdminSessionService.name);

  constructor(private readonly repo: AdminAuthRepository) {}

  private policy(): AdminSessionPolicy {
    return getAdminSessionPolicy();
  }

  /** Create a brand-new device session. One row per browser, always. */
  async create(
    adminUserId: string,
    meta: SessionMeta,
    opts: { mfaVerified?: boolean } = {},
  ): Promise<IssuedSession> {
    const policy = this.policy();
    const client = parseClient(meta.userAgent);
    const isNewDevice = !(await this.repo.hasSeenDevice(
      adminUserId,
      client.clientName,
      client.clientOs,
    ));

    const sessionToken = generateSecureToken(48);
    const now = new Date();
    // Absolute ceiling, fixed at creation. Rotation never moves it — that is
    // what makes it a real bound rather than an indefinitely sliding one.
    const expiresAt = new Date(now.getTime() + policy.absoluteTtlMs);

    const [session] = await this.repo.createSession({
      adminUserId,
      tokenHash: hashToken(sessionToken),
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      clientName: client.clientName,
      clientOs: client.clientOs,
      deviceLabel: client.deviceLabel,
      lastActivityAt: now,
      mfaVerifiedAt: opts.mfaVerified ? now : null,
      // A fresh login is itself a strong authentication, so it satisfies
      // step-up for the first few minutes rather than immediately prompting
      // an admin who just typed their password and a TOTP code.
      stepUpVerifiedAt: opts.mfaVerified ? now : null,
      expiresAt,
    });

    const validUntil = new Date(Math.min(expiresAt.getTime(), now.getTime() + policy.idleTtlMs));
    return {
      sessionId: session!.id,
      sessionToken,
      expiresAt: validUntil,
      ttlMs: validUntil.getTime() - now.getTime(),
      deviceLabel: client.deviceLabel,
      isNewDevice,
    };
  }

  /**
   * Decide what a presented credential means for the session that owns it.
   *
   * Shared by request authentication and by refresh so the two can never
   * disagree about whether a token is acceptable.
   */
  private async settle(session: AdminSessionRow, presentedHash: string): Promise<Settled> {
    const policy = this.policy();

    // End of life is evaluated BEFORE revocation state: an expired session is
    // an ordinary event, never a security incident, and must not be reported
    // as reuse or raise any alarm.
    const eol = sessionEndOfLife(session, policy);
    if (eol) return { kind: 'dead', reason: eol === 'idle' ? 'idle' : 'expired', session };
    if (session.revokedAt) return { kind: 'dead', reason: 'revoked', session };

    if (session.tokenHash === presentedHash) {
      return { kind: 'live', session, via: 'current' };
    }

    if (session.nextTokenHash === presentedHash) {
      // First sighting of the successor: the browser has it, so it becomes the
      // current credential and the old one starts its short retirement.
      const promoted = await this.repo.promotePendingToken(session.id, presentedHash);
      if (promoted) return { kind: 'live', session: promoted, via: 'current' };
      // A sibling request promoted it between our read and our write.
      const [current] = await this.repo.findSessionByIdAnyOwner(session.id);
      if (current && !current.revokedAt && current.tokenHash === presentedHash) {
        return { kind: 'live', session: current, via: 'current' };
      }
      return { kind: 'dead', reason: current?.revokedAt ? 'revoked' : 'unknown', session };
    }

    if (session.prevTokenHash === presentedHash) {
      const rotatedAt = session.rotatedAt?.getTime() ?? 0;
      if (Date.now() - rotatedAt <= policy.rotationGraceMs) {
        // A request that left the browser just before the successor arrived.
        return { kind: 'live', session, via: 'previous' };
      }
      // The successor has been in use for longer than any in-flight request
      // could explain, yet the retired credential is back. Two parties hold
      // tokens for this session: end it. Only this session — never the
      // account's other devices.
      this.logger.warn(
        JSON.stringify({
          event: 'admin_session_token_reuse',
          sessionId: session.id,
          adminUserId: session.adminUserId,
          secondsSinceRotation: Math.round((Date.now() - rotatedAt) / 1000),
        }),
      );
      await this.repo.revokeSession(session.id, SESSION_REVOKE_REASONS.TOKEN_REPLAY);
      return { kind: 'dead', reason: 'reuse_detected', session };
    }

    return { kind: 'dead', reason: 'unknown' };
  }

  /** Resolve the session behind a raw cookie value, for request authentication. */
  async findActive(sessionToken: string): Promise<AdminSessionRow | null> {
    const outcome = await this.authenticate(sessionToken);
    return outcome.status === 'ok' ? outcome.session : null;
  }

  async authenticate(sessionToken: string): Promise<AuthenticationOutcome> {
    const presentedHash = hashToken(sessionToken);
    const [session] = await this.repo.findSessionByAnyHash(presentedHash);
    if (!session) return { status: 'rejected', reason: 'unknown' };
    return this.authenticateRow(session, presentedHash);
  }

  /** As `authenticate`, for a caller that already loaded the row. */
  async authenticateRow(
    session: AdminSessionRow,
    presentedHash: string,
  ): Promise<AuthenticationOutcome> {
    const settled = await this.settle(session, presentedHash);
    if (settled.kind === 'dead') return { status: 'rejected', reason: settled.reason };
    return { status: 'ok', session: settled.session };
  }

  /**
   * Issue the next credential for an existing session.
   *
   * Returns a discriminated outcome rather than throwing, so the caller can
   * distinguish "sign in again" (expired) from "something is wrong" (reuse)
   * and audit them differently.
   */
  async rotate(sessionToken: string, meta: SessionMeta): Promise<RotationOutcome> {
    const policy = this.policy();
    const presentedHash = hashToken(sessionToken);
    const [found] = await this.repo.findSessionByAnyHash(presentedHash);
    if (!found) return { status: 'unknown' };

    const settled = await this.settle(found, presentedHash);
    if (settled.kind === 'dead') {
      if (settled.reason === 'expired') return { status: 'expired', reason: 'absolute' };
      if (settled.reason === 'idle') return { status: 'expired', reason: 'idle' };
      if (settled.reason === 'unknown') return { status: 'unknown' };
      return {
        status: 'revoked',
        reuseDetected: settled.reason === 'reuse_detected',
        sessionId: settled.session?.id,
        adminUserId: settled.session?.adminUserId,
      };
    }

    const session = settled.session;
    const replayed = {
      status: 'replayed' as const,
      sessionId: session.id,
      adminUserId: session.adminUserId,
    };

    // The retired credential inside its grace window: a request that raced the
    // successor. The browser already holds the newer cookie.
    if (settled.via === 'previous') return replayed;

    // A successor was issued moments ago and has not been seen yet: this is a
    // sibling tab, or a retry of a refresh whose response is still in flight.
    // Issuing a second successor here would orphan the first, so the caller
    // gets an access token and keeps whichever cookie it has. Both are valid.
    const pendingAge = session.nextIssuedAt ? Date.now() - session.nextIssuedAt.getTime() : null;
    if (session.nextTokenHash && pendingAge !== null && pendingAge <= policy.rotationGraceMs) {
      return replayed;
    }

    const nextToken = generateSecureToken(48);
    const updated = await this.repo.issuePendingToken(
      session.id,
      session.tokenHash,
      session.nextTokenHash ?? null,
      hashToken(nextToken),
      { ipAddress: meta.ip, userAgent: meta.userAgent },
    );

    if (!updated) {
      // Another refresh wrote to this row between our read and our write.
      // That is a race, not an attack.
      const [current] = await this.repo.findSessionByIdAnyOwner(session.id);
      if (!current || current.revokedAt) {
        return { status: 'revoked', reuseDetected: false, sessionId: session.id };
      }
      return replayed;
    }

    return {
      status: 'rotated',
      sessionId: updated.id,
      adminUserId: updated.adminUserId,
      sessionToken: nextToken,
      expiresAt: sessionValidUntil(updated, policy),
    };
  }

  touch(sessionId: string) {
    return this.repo.touchSession(sessionId);
  }

  revoke(sessionId: string, reason: string) {
    return this.repo.revokeSession(sessionId, reason);
  }

  revokeAll(adminUserId: string, reason: string, exceptSessionId?: string) {
    return this.repo.revokeAllSessions(adminUserId, reason, exceptSessionId);
  }

  async revokeByToken(sessionToken: string, reason: string) {
    const [session] = await this.repo.findSessionByAnyHash(hashToken(sessionToken));
    if (!session) return null;
    // Revoke regardless of expiry so cookie-based sign-out always works, even
    // from a session that has already lapsed.
    await this.repo.revokeSession(session.id, reason);
    return session;
  }

  async countActive(adminUserId: string) {
    return (await this.list(adminUserId)).length;
  }

  /** Sessions for the security page, with the caller's own device flagged. */
  async list(adminUserId: string, currentSessionId?: string) {
    const policy = this.policy();
    const sessions = await this.repo.listSessions(adminUserId);
    return sessions
      .filter((s) => sessionEndOfLife(s, policy) === null)
      .map((s) => ({
        id: s.id,
        current: s.id === currentSessionId,
        deviceLabel: s.deviceLabel ?? parseClient(s.userAgent).deviceLabel,
        clientName: s.clientName,
        clientOs: s.clientOs,
        ipAddress: s.ipAddress,
        lastActivityAt: s.lastActivityAt,
        createdAt: s.createdAt,
        expiresAt: sessionValidUntil(s, policy, s.lastActivityAt.getTime()),
        mfaVerifiedAt: s.mfaVerifiedAt,
      }));
  }

  // ─── Step-up re-authentication ─────────────────────────────────────────────

  markStepUp(sessionId: string) {
    return this.repo.markStepUp(sessionId);
  }

  /**
   * Whether this session re-authenticated recently enough to perform a
   * sensitive operation. Stored on the session row rather than in Redis so it
   * survives a cache flush and works identically across API instances.
   */
  static hasFreshStepUp(stepUpVerifiedAt: Date | null | undefined): boolean {
    if (!stepUpVerifiedAt) return false;
    return Date.now() - stepUpVerifiedAt.getTime() <= ADMIN_STEP_UP_TTL_MS;
  }
}
