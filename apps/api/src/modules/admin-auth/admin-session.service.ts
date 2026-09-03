import { Injectable, Logger } from '@nestjs/common';
import { generateSecureToken, hashToken } from '@repo/utils';
import { AdminAuthRepository } from './admin-auth.repository';
import { parseClient } from './admin-device.util';
import {
  ADMIN_ROTATION_GRACE_MS,
  ADMIN_SESSION_TTL_MS,
  ADMIN_STEP_UP_TTL_MS,
} from '../../common/constants';

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export interface IssuedSession {
  sessionId: string;
  /** Raw token — goes into the HttpOnly cookie and is never persisted. */
  sessionToken: string;
  expiresAt: Date;
  ttlMs: number;
  deviceLabel: string;
  isNewDevice: boolean;
}

export type RotationOutcome =
  | { status: 'rotated'; sessionId: string; adminUserId: string; sessionToken: string; expiresAt: Date }
  | { status: 'replayed'; sessionId: string; adminUserId: string }
  | { status: 'expired' }
  | { status: 'revoked' }
  | { status: 'unknown' };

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
 * The product requirement is that an administrator working from the same
 * browser stays signed in for up to 180 days. The naive way to deliver that is
 * a 180-day access token — which would be unrevocable, would survive a role
 * change, and could not be listed or signed out. Instead:
 *
 *   * the ACCESS TOKEN stays at 15 minutes;
 *   * a ROW in `admin_sessions` represents the device and lives up to 180 days;
 *   * an opaque random token in an HttpOnly cookie points at that row;
 *   * `AdminAuthGuard` re-reads the row on every single request, so revocation
 *     is immediate and server-enforced.
 *
 * ## Why each browser gets its own row
 *
 * The cookie is set per browser profile by construction, and every login
 * INSERTs a new row rather than reusing one. There is no shared "remember this
 * user" credential anywhere, so signing in on a laptop cannot authenticate a
 * phone, and revoking one device leaves the others untouched.
 *
 * ## Rotation and replay
 *
 * Each refresh mints a new token and demotes the old hash to `prev_token_hash`.
 * Presenting the previous token within `ADMIN_ROTATION_GRACE_MS` is treated as
 * a benign concurrent replay — several tabs racing the same refresh, which is
 * the normal case once an access token expires. Presenting it *after* that
 * window is treated as theft: the whole session is revoked. Getting this
 * distinction wrong in either direction is what produces "randomly logged out"
 * reports, so the grace window is deliberate, narrow, and tested.
 */
@Injectable()
export class AdminSessionService {
  private readonly logger = new Logger(AdminSessionService.name);

  constructor(private readonly repo: AdminAuthRepository) {}

  /** Create a brand-new device session. One row per browser, always. */
  async create(
    adminUserId: string,
    meta: SessionMeta,
    opts: { mfaVerified?: boolean } = {},
  ): Promise<IssuedSession> {
    const client = parseClient(meta.userAgent);
    const isNewDevice = !(await this.repo.hasSeenDevice(
      adminUserId,
      client.clientName,
      client.clientOs,
    ));

    const sessionToken = generateSecureToken(48);
    const now = new Date();
    // Absolute ceiling, fixed at creation. Rotation never moves it — that is
    // what makes 180 days a real bound rather than an indefinitely sliding one.
    const expiresAt = new Date(now.getTime() + ADMIN_SESSION_TTL_MS);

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

    return {
      sessionId: session!.id,
      sessionToken,
      expiresAt,
      ttlMs: ADMIN_SESSION_TTL_MS,
      deviceLabel: client.deviceLabel,
      isNewDevice,
    };
  }

  /** Resolve the session behind a raw cookie value, for request authentication. */
  async findActive(sessionToken: string) {
    const [session] = await this.repo.findActiveSessionByHash(hashToken(sessionToken));
    return session ?? null;
  }

  /**
   * Rotate the credential on an existing session.
   *
   * Returns a discriminated outcome rather than throwing, so the caller can
   * distinguish "sign in again" (expired) from "something is wrong" (replay)
   * and audit them differently.
   */
  async rotate(sessionToken: string, meta: SessionMeta): Promise<RotationOutcome> {
    const presentedHash = hashToken(sessionToken);
    const [session] = await this.repo.findSessionByCurrentOrPreviousHash(presentedHash);
    if (!session) return { status: 'unknown' };

    // Expiry is evaluated BEFORE revocation state: an expired session is an
    // ordinary end-of-life, never a security incident, and must not be reported
    // as a replay or trigger any alarm.
    if (session.expiresAt <= new Date()) return { status: 'expired' };
    if (session.revokedAt) return { status: 'revoked' };

    const isPrevious = session.prevTokenHash === presentedHash && session.tokenHash !== presentedHash;
    if (isPrevious) {
      const rotatedAt = session.rotatedAt?.getTime() ?? 0;
      if (Date.now() - rotatedAt <= ADMIN_ROTATION_GRACE_MS) {
        // A sibling request from the same page load. Let it through on the
        // current credential; it already holds the cookie the winner set.
        return { status: 'replayed', sessionId: session.id, adminUserId: session.adminUserId };
      }
      // Outside the window this is a token that should no longer exist
      // anywhere. Treat it as theft and kill the session.
      this.logger.warn(
        `Admin session token replay detected for session ${session.id}; revoking the session.`,
      );
      await this.repo.revokeSession(session.id, SESSION_REVOKE_REASONS.TOKEN_REPLAY);
      return { status: 'revoked' };
    }

    const nextToken = generateSecureToken(48);
    const updated = await this.repo.rotateSessionToken(
      session.id,
      presentedHash,
      hashToken(nextToken),
      { ipAddress: meta.ip, userAgent: meta.userAgent },
    );

    if (!updated) {
      // Another request rotated this exact row between our read and our write.
      // That is the race, not an attack: re-read and apply the same grace rule.
      const [current] = await this.repo.findSessionByIdAnyOwner(session.id);
      if (!current || current.revokedAt) return { status: 'revoked' };
      const rotatedAt = current.rotatedAt?.getTime() ?? 0;
      if (Date.now() - rotatedAt <= ADMIN_ROTATION_GRACE_MS) {
        return { status: 'replayed', sessionId: current.id, adminUserId: current.adminUserId };
      }
      return { status: 'revoked' };
    }

    return {
      status: 'rotated',
      sessionId: updated.id,
      adminUserId: updated.adminUserId,
      sessionToken: nextToken,
      expiresAt: updated.expiresAt,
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
    const [session] = await this.repo.findSessionByHash(hashToken(sessionToken));
    if (!session) return null;
    // Revoke regardless of expiry so cookie-based sign-out always works, even
    // from a session that has already lapsed.
    await this.repo.revokeSession(session.id, reason);
    return session;
  }

  countActive(adminUserId: string) {
    return this.repo.countActiveSessions(adminUserId);
  }

  /** Sessions for the security page, with the caller's own device flagged. */
  async list(adminUserId: string, currentSessionId?: string) {
    const sessions = await this.repo.listSessions(adminUserId);
    return sessions.map((s) => ({
      id: s.id,
      current: s.id === currentSessionId,
      deviceLabel: s.deviceLabel ?? parseClient(s.userAgent).deviceLabel,
      clientName: s.clientName,
      clientOs: s.clientOs,
      ipAddress: s.ipAddress,
      lastActivityAt: s.lastActivityAt,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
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
