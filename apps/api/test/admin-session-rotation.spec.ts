import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashToken } from '@repo/utils';
import {
  AdminSessionService,
  SESSION_REVOKE_REASONS,
} from '../src/modules/admin-auth/admin-session.service';
import { getAdminSessionPolicy } from '../src/modules/admin-auth/admin-session.policy';

const POLICY = getAdminSessionPolicy({});
const GRACE_MS = POLICY.rotationGraceMs;

/**
 * In-memory stand-in for `AdminAuthRepository`, faithful to the two properties
 * the rotation logic actually depends on:
 *
 *   * `rotateSessionToken` is a COMPARE-AND-SET — it only writes when the row
 *     still holds the hash the caller read, and returns null otherwise. This is
 *     what makes the concurrent-refresh race testable.
 *   * lookups distinguish the current credential from the previous one.
 */
interface Row {
  id: string;
  adminUserId: string;
  tokenHash: string;
  prevTokenHash: string | null;
  rotatedAt: Date | null;
  nextTokenHash: string | null;
  nextIssuedAt: Date | null;
  revokedAt: Date | null;
  revokeReason: string | null;
  expiresAt: Date;
  createdAt: Date;
  lastActivityAt: Date;
  mfaVerifiedAt: Date | null;
  stepUpVerifiedAt: Date | null;
  ipAddress?: string;
  userAgent?: string;
  clientName?: string;
  clientOs?: string;
  deviceLabel?: string;
}

class FakeRepo {
  rows: Row[] = [];
  private seq = 0;
  seenDevices = new Set<string>();

  async createSession(data: Partial<Row>) {
    const row: Row = {
      id: `session-${++this.seq}`,
      adminUserId: data.adminUserId!,
      tokenHash: data.tokenHash!,
      prevTokenHash: null,
      rotatedAt: null,
      nextTokenHash: null,
      nextIssuedAt: null,
      revokedAt: null,
      revokeReason: null,
      expiresAt: data.expiresAt!,
      createdAt: new Date(),
      lastActivityAt: new Date(),
      mfaVerifiedAt: data.mfaVerifiedAt ?? null,
      stepUpVerifiedAt: data.stepUpVerifiedAt ?? null,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      clientName: data.clientName,
      clientOs: data.clientOs,
      deviceLabel: data.deviceLabel,
    };
    this.rows.push(row);
    if (data.clientName && data.clientOs) {
      this.seenDevices.add(`${data.adminUserId}:${data.clientName}:${data.clientOs}`);
    }
    return [row];
  }

  async findSessionByHash(hash: string) {
    return this.rows.filter((r) => r.tokenHash === hash).slice(0, 1);
  }

  async findActiveSessionByHash(hash: string) {
    const now = new Date();
    return this.rows
      .filter((r) => r.tokenHash === hash && !r.revokedAt && r.expiresAt > now)
      .slice(0, 1);
  }

  async findSessionByCurrentOrPreviousHash(hash: string) {
    return this.rows
      .filter((r) => r.tokenHash === hash || r.prevTokenHash === hash)
      .slice(0, 1);
  }

  async findSessionByIdAnyOwner(id: string) {
    return this.rows.filter((r) => r.id === id).slice(0, 1);
  }

  async rotateSessionToken(
    sessionId: string,
    expectedCurrentHash: string,
    nextHash: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const row = this.rows.find(
      (r) => r.id === sessionId && r.tokenHash === expectedCurrentHash && !r.revokedAt,
    );
    if (!row) return null;
    row.prevTokenHash = expectedCurrentHash;
    row.tokenHash = nextHash;
    row.rotatedAt = new Date();
    row.lastActivityAt = new Date();
    if (meta.ipAddress) row.ipAddress = meta.ipAddress;
    if (meta.userAgent) row.userAgent = meta.userAgent;
    return row;
  }

  async findSessionByAnyHash(hash: string) {
    return this.rows
      .filter((r) => r.tokenHash === hash || r.nextTokenHash === hash || r.prevTokenHash === hash)
      .slice(0, 1);
  }

  /** Lets a test lose the race on purpose: runs once, just before the next write. */
  beforeNextWrite: (() => void) | null = null;

  async issuePendingToken(
    sessionId: string,
    expectedCurrentHash: string,
    expectedPendingHash: string | null,
    pendingHash: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const hook = this.beforeNextWrite;
    this.beforeNextWrite = null;
    hook?.();
    const row = this.rows.find(
      (r) =>
        r.id === sessionId &&
        r.tokenHash === expectedCurrentHash &&
        r.nextTokenHash === expectedPendingHash &&
        !r.revokedAt,
    );
    if (!row) return null;
    row.nextTokenHash = pendingHash;
    row.nextIssuedAt = new Date();
    row.lastActivityAt = new Date();
    if (meta.ipAddress) row.ipAddress = meta.ipAddress;
    if (meta.userAgent) row.userAgent = meta.userAgent;
    return row;
  }

  async promotePendingToken(sessionId: string, pendingHash: string) {
    const row = this.rows.find(
      (r) => r.id === sessionId && r.nextTokenHash === pendingHash && !r.revokedAt,
    );
    if (!row) return null;
    row.prevTokenHash = row.tokenHash;
    row.tokenHash = pendingHash;
    row.nextTokenHash = null;
    row.nextIssuedAt = null;
    row.rotatedAt = new Date();
    row.lastActivityAt = new Date();
    return row;
  }

  async revokeSession(id: string, reason: string) {
    const row = this.rows.find((r) => r.id === id && !r.revokedAt);
    if (row) {
      row.revokedAt = new Date();
      row.revokeReason = reason;
    }
  }

  async revokeAllSessions(adminUserId: string, reason: string, exceptSessionId?: string) {
    for (const row of this.rows) {
      if (row.adminUserId !== adminUserId || row.revokedAt) continue;
      if (exceptSessionId && row.id === exceptSessionId) continue;
      row.revokedAt = new Date();
      row.revokeReason = reason;
    }
  }

  async touchSession(id: string) {
    const row = this.rows.find((r) => r.id === id);
    if (row) row.lastActivityAt = new Date();
  }

  async markStepUp(id: string) {
    const row = this.rows.find((r) => r.id === id);
    if (row) row.stepUpVerifiedAt = new Date();
  }

  async listSessions(adminUserId: string) {
    const now = new Date();
    return this.rows.filter(
      (r) => r.adminUserId === adminUserId && !r.revokedAt && r.expiresAt > now,
    );
  }

  async countActiveSessions(adminUserId: string) {
    return (await this.listSessions(adminUserId)).length;
  }

  async hasSeenDevice(adminUserId: string, clientName: string, clientOs: string) {
    return this.seenDevices.has(`${adminUserId}:${clientName}:${clientOs}`);
  }
}

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const EDGE_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const SAFARI_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

describe('AdminSessionService', () => {
  let repo: FakeRepo;
  let service: AdminSessionService;

  beforeEach(() => {
    repo = new FakeRepo();
    service = new AdminSessionService(repo as never);
    vi.useRealTimers();
  });

  describe('session creation', () => {
    it('stores only a hash of the session token', async () => {
      const issued = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      expect(repo.rows[0]!.tokenHash).toBe(hashToken(issued.sessionToken));
      // The raw credential must exist nowhere in the persisted row.
      expect(JSON.stringify(repo.rows[0])).not.toContain(issued.sessionToken);
    });

    it('fixes the absolute expiry at sign-in and hands the cookie the idle window', async () => {
      const before = Date.now();
      const issued = await service.create('admin-1', {});

      const absolute = repo.rows[0]!.expiresAt.getTime() - before;
      expect(absolute).toBeGreaterThan(POLICY.absoluteTtlMs - 5_000);
      expect(absolute).toBeLessThanOrEqual(POLICY.absoluteTtlMs + 5_000);

      // The cookie outlives neither bound: unused, the session ends at idle.
      const cookie = issued.expiresAt.getTime() - before;
      expect(cookie).toBeGreaterThan(POLICY.idleTtlMs - 5_000);
      expect(cookie).toBeLessThanOrEqual(POLICY.idleTtlMs + 5_000);
      expect(issued.ttlMs).toBeLessThanOrEqual(POLICY.idleTtlMs);
    });

    it('records the device label without fingerprinting', async () => {
      const issued = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      expect(issued.deviceLabel).toBe('Chrome · Windows');
    });

    it('flags the first sign-in from a device and not the second', async () => {
      const first = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      expect(first.isNewDevice).toBe(true);
      const second = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      expect(second.isNewDevice).toBe(false);
    });
  });

  describe('per-device isolation', () => {
    it('gives every browser an independent session with a distinct credential', async () => {
      const chrome = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const edge = await service.create('admin-1', { userAgent: EDGE_WINDOWS });
      const phone = await service.create('admin-1', { userAgent: SAFARI_IOS });

      const tokens = [chrome.sessionToken, edge.sessionToken, phone.sessionToken];
      expect(new Set(tokens).size).toBe(3);
      expect(new Set([chrome.sessionId, edge.sessionId, phone.sessionId]).size).toBe(3);
      expect(await repo.countActiveSessions('admin-1')).toBe(3);
    });

    it('does not let one browser authenticate with another browser token', async () => {
      const chrome = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const edge = await service.create('admin-1', { userAgent: EDGE_WINDOWS });

      const resolvedFromChrome = await service.findActive(chrome.sessionToken);
      expect(resolvedFromChrome?.id).toBe(chrome.sessionId);
      expect(resolvedFromChrome?.id).not.toBe(edge.sessionId);
    });

    it('revoking one device leaves the others signed in', async () => {
      const chrome = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const edge = await service.create('admin-1', { userAgent: EDGE_WINDOWS });
      const phone = await service.create('admin-1', { userAgent: SAFARI_IOS });

      await service.revoke(edge.sessionId, SESSION_REVOKE_REASONS.SELF_REVOKED);

      expect(await service.findActive(chrome.sessionToken)).not.toBeNull();
      expect(await service.findActive(edge.sessionToken)).toBeNull();
      expect(await service.findActive(phone.sessionToken)).not.toBeNull();
    });

    it('"sign out other devices" keeps the current one alive', async () => {
      const current = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const other1 = await service.create('admin-1', { userAgent: EDGE_WINDOWS });
      const other2 = await service.create('admin-1', { userAgent: SAFARI_IOS });

      await service.revokeAll('admin-1', SESSION_REVOKE_REASONS.LOGOUT_OTHERS, current.sessionId);

      expect(await service.findActive(current.sessionToken)).not.toBeNull();
      expect(await service.findActive(other1.sessionToken)).toBeNull();
      expect(await service.findActive(other2.sessionToken)).toBeNull();
    });

    it('never revokes another admin sessions', async () => {
      const mine = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const theirs = await service.create('admin-2', { userAgent: CHROME_WINDOWS });

      await service.revokeAll('admin-1', SESSION_REVOKE_REASONS.PASSWORD_CHANGED);

      expect(await service.findActive(mine.sessionToken)).toBeNull();
      expect(await service.findActive(theirs.sessionToken)).not.toBeNull();
    });
  });

  describe('rotation', () => {
    /** Refresh, then use the new cookie once — what a browser does. */
    async function refreshAndUse(token: string): Promise<string> {
      const result = await service.rotate(token, {});
      if (result.status !== 'rotated') throw new Error(`expected rotation, got ${result.status}`);
      expect(await service.findActive(result.sessionToken)).not.toBeNull();
      return result.sessionToken;
    }

    it('issues a new credential on every refresh', async () => {
      const issued = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const result = await service.rotate(issued.sessionToken, {});

      expect(result.status).toBe('rotated');
      if (result.status !== 'rotated') throw new Error('unreachable');
      expect(result.sessionToken).not.toBe(issued.sessionToken);
      expect(result.sessionId).toBe(issued.sessionId);
      // Only a hash of the successor is stored.
      expect(repo.rows[0]!.nextTokenHash).toBe(hashToken(result.sessionToken));
      expect(JSON.stringify(repo.rows[0])).not.toContain(result.sessionToken);
    });

    it('retires the old credential once the browser uses the new one', async () => {
      const issued = await service.create('admin-1', {});
      const next = await refreshAndUse(issued.sessionToken);

      expect(repo.rows[0]!.tokenHash).toBe(hashToken(next));
      expect(repo.rows[0]!.prevTokenHash).toBe(hashToken(issued.sessionToken));
      expect(repo.rows[0]!.nextTokenHash).toBeNull();

      // Past the grace window the retired credential authenticates nothing.
      repo.rows[0]!.rotatedAt = new Date(Date.now() - GRACE_MS - 1000);
      expect(await service.findActive(issued.sessionToken)).toBeNull();
    });

    it('keeps the browser signed in when the refresh response is lost', async () => {
      // The regression this design exists for. The server issues a successor,
      // but the response never reaches the browser: an API restart mid-deploy,
      // a dropped connection, a tab closed while the request was in flight.
      const issued = await service.create('admin-1', {});
      const lost = await service.rotate(issued.sessionToken, {});
      expect(lost.status).toBe('rotated');

      // The browser still holds the ORIGINAL cookie, and it still works...
      expect(await service.findActive(issued.sessionToken)).not.toBeNull();

      // ...including long after any grace window has passed.
      repo.rows[0]!.nextIssuedAt = new Date(Date.now() - 6 * 60 * 60 * 1000);
      expect(await service.findActive(issued.sessionToken)).not.toBeNull();

      // Its next refresh simply issues a fresh successor. Nothing is revoked.
      const retry = await service.rotate(issued.sessionToken, {});
      expect(retry.status).toBe('rotated');
      expect(repo.rows[0]!.revokedAt).toBeNull();

      // The successor from the lost response was never delivered and is dead.
      if (lost.status !== 'rotated') throw new Error('unreachable');
      expect(await service.findActive(lost.sessionToken)).toBeNull();
    });

    it('never extends the absolute expiry, however often it rotates', async () => {
      const issued = await service.create('admin-1', {});
      const originalExpiry = repo.rows[0]!.expiresAt.getTime();

      let token = issued.sessionToken;
      for (let i = 0; i < 5; i++) token = await refreshAndUse(token);

      expect(repo.rows[0]!.expiresAt.getTime()).toBe(originalExpiry);
      expect(repo.rows[0]!.rotatedAt).not.toBeNull();
    });

    it('slides the idle window forward on each refresh, inside the ceiling', async () => {
      const issued = await service.create('admin-1', {});
      repo.rows[0]!.lastActivityAt = new Date(Date.now() - 10 * 86_400_000);

      const result = await service.rotate(issued.sessionToken, {});
      if (result.status !== 'rotated') throw new Error('unreachable');

      expect(Date.now() - repo.rows[0]!.lastActivityAt.getTime()).toBeLessThan(5_000);
      // The cookie is handed the idle window from now, never past the ceiling.
      const cookieMs = result.expiresAt.getTime() - Date.now();
      expect(cookieMs).toBeGreaterThan(POLICY.idleTtlMs - 5_000);
      expect(result.expiresAt.getTime()).toBeLessThanOrEqual(repo.rows[0]!.expiresAt.getTime());
    });

    it('gives sibling tabs an access token without minting a second successor', async () => {
      // Several tabs, or several requests of one page load, refresh together.
      const issued = await service.create('admin-1', {});
      const winner = await service.rotate(issued.sessionToken, {});
      expect(winner.status).toBe('rotated');
      const pending = repo.rows[0]!.nextTokenHash;

      const siblings = await Promise.all([
        service.rotate(issued.sessionToken, {}),
        service.rotate(issued.sessionToken, {}),
        service.rotate(issued.sessionToken, {}),
      ]);

      expect(siblings.every((o) => o.status === 'replayed')).toBe(true);
      // The winner's successor was not overwritten, so its cookie stays valid.
      expect(repo.rows[0]!.nextTokenHash).toBe(pending);
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('lets exactly one of many simultaneous refreshes issue the successor', async () => {
      const issued = await service.create('admin-1', {});
      const outcomes = await Promise.all(
        Array.from({ length: 8 }, () => service.rotate(issued.sessionToken, {})),
      );

      expect(outcomes.filter((o) => o.status === 'rotated')).toHaveLength(1);
      expect(outcomes.filter((o) => o.status === 'replayed')).toHaveLength(7);
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('treats losing the write race as a sibling, not as theft', async () => {
      const issued = await service.create('admin-1', {});
      // Another tab writes its successor between this refresh's read and write.
      repo.beforeNextWrite = () => {
        repo.rows[0]!.nextTokenHash = 'a-sibling-tabs-successor';
        repo.rows[0]!.nextIssuedAt = new Date();
      };

      const result = await service.rotate(issued.sessionToken, {});
      expect(result.status).toBe('replayed');
      expect(repo.rows[0]!.nextTokenHash).toBe('a-sibling-tabs-successor');
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('accepts a request that was in flight when the cookie rotated', async () => {
      const issued = await service.create('admin-1', {});
      await refreshAndUse(issued.sessionToken);

      // Sent with the old cookie a moment before the new one arrived.
      expect(await service.findActive(issued.sessionToken)).not.toBeNull();
      const sibling = await service.rotate(issued.sessionToken, {});
      expect(sibling.status).toBe('replayed');
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('revokes the session when a retired token is reused after the grace window', async () => {
      // Two parties hold credentials for one session: the successor is in use,
      // and the token it replaced comes back later.
      const issued = await service.create('admin-1', {});
      const next = await refreshAndUse(issued.sessionToken);
      repo.rows[0]!.rotatedAt = new Date(Date.now() - GRACE_MS - 1000);

      const replay = await service.rotate(issued.sessionToken, {});
      expect(replay.status).toBe('revoked');
      if (replay.status !== 'revoked') throw new Error('unreachable');
      expect(replay.reuseDetected).toBe(true);
      expect(repo.rows[0]!.revokeReason).toBe(SESSION_REVOKE_REASONS.TOKEN_REPLAY);

      // The thief's newer credential dies with the session.
      expect(await service.findActive(next)).toBeNull();
    });

    it('detects reuse on an ordinary request, not only on refresh', async () => {
      const issued = await service.create('admin-1', {});
      await refreshAndUse(issued.sessionToken);
      repo.rows[0]!.rotatedAt = new Date(Date.now() - GRACE_MS - 1000);

      const outcome = await service.authenticate(issued.sessionToken);
      expect(outcome).toEqual({ status: 'rejected', reason: 'reuse_detected' });
      expect(repo.rows[0]!.revokedAt).not.toBeNull();
    });

    it('revokes only the reused session, never the admin other devices', async () => {
      const laptop = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const phone = await service.create('admin-1', { userAgent: SAFARI_IOS });
      const colleague = await service.create('admin-2', { userAgent: EDGE_WINDOWS });

      await refreshAndUse(laptop.sessionToken);
      repo.rows[0]!.rotatedAt = new Date(Date.now() - GRACE_MS - 1000);
      await service.rotate(laptop.sessionToken, {});

      expect(repo.rows.find((r) => r.id === laptop.sessionId)!.revokedAt).not.toBeNull();
      expect(await service.findActive(phone.sessionToken)).not.toBeNull();
      expect(await service.findActive(colleague.sessionToken)).not.toBeNull();
    });

    it('rejects a revoked session without resurrecting it', async () => {
      const issued = await service.create('admin-1', {});
      await service.revoke(issued.sessionId, SESSION_REVOKE_REASONS.LOGOUT);

      const result = await service.rotate(issued.sessionToken, {});
      expect(result.status).toBe('revoked');
      if (result.status !== 'revoked') throw new Error('unreachable');
      expect(result.reuseDetected).toBe(false);
    });

    it('reports an expired session as expired, never as an attack', async () => {
      const issued = await service.create('admin-1', {});
      repo.rows[0]!.expiresAt = new Date(Date.now() - 1000);

      const result = await service.rotate(issued.sessionToken, {});
      // An ordinary end-of-life must not revoke anything or raise an alarm.
      expect(result).toEqual({ status: 'expired', reason: 'absolute' });
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('requires sign-in again once the absolute lifetime has passed', async () => {
      const issued = await service.create('admin-1', {});
      // In daily use, but signed in longer ago than the ceiling allows.
      repo.rows[0]!.createdAt = new Date(Date.now() - POLICY.absoluteTtlMs - 1000);
      repo.rows[0]!.expiresAt = new Date(Date.now() + 86_400_000);

      expect(await service.rotate(issued.sessionToken, {})).toEqual({
        status: 'expired',
        reason: 'absolute',
      });
      expect(await service.findActive(issued.sessionToken)).toBeNull();
    });

    it('ends a session left unused past the idle window', async () => {
      const issued = await service.create('admin-1', {});
      repo.rows[0]!.lastActivityAt = new Date(Date.now() - POLICY.idleTtlMs - 1000);

      expect(await service.rotate(issued.sessionToken, {})).toEqual({
        status: 'expired',
        reason: 'idle',
      });
      expect(await service.findActive(issued.sessionToken)).toBeNull();
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('rejects a token that belongs to no session', async () => {
      expect(await service.rotate('totally-made-up-token', {})).toEqual({ status: 'unknown' });
      expect(await service.authenticate('totally-made-up-token')).toEqual({
        status: 'rejected',
        reason: 'unknown',
      });
    });

    it('survives three hours of refreshing every twelve minutes', async () => {
      const issued = await service.create('admin-1', {});
      let token = issued.sessionToken;
      for (let i = 0; i < 15; i++) {
        token = await refreshAndUse(token);
        // Age the rotation as twelve minutes of real work would.
        repo.rows[0]!.rotatedAt = new Date(Date.now() - 12 * 60_000);
      }
      expect(await service.findActive(token)).not.toBeNull();
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });
  });

  describe('session fixation', () => {
    it('never reuses a session row or credential across sign-ins', async () => {
      const first = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const second = await service.create('admin-1', { userAgent: CHROME_WINDOWS });

      expect(second.sessionId).not.toBe(first.sessionId);
      expect(second.sessionToken).not.toBe(first.sessionToken);
      // A pre-existing credential is never adopted — there is nothing an
      // attacker can plant in the browser beforehand that survives a login.
      expect(repo.rows).toHaveLength(2);
    });
  });

  describe('revocation is server-enforced', () => {
    it('rejects a revoked session even when the caller still holds the token', async () => {
      const issued = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      expect(await service.findActive(issued.sessionToken)).not.toBeNull();

      await service.revoke(issued.sessionId, SESSION_REVOKE_REASONS.ACCOUNT_DISABLED);

      // Deleting a cookie is not a sign-out; revoking the row is.
      expect(await service.findActive(issued.sessionToken)).toBeNull();
    });

    it('records why a session was revoked', async () => {
      const issued = await service.create('admin-1', {});
      await service.revoke(issued.sessionId, SESSION_REVOKE_REASONS.PASSWORD_CHANGED);
      expect(repo.rows[0]!.revokeReason).toBe('password_changed');
    });

    it('revokes by token even after expiry, so sign-out always works', async () => {
      const issued = await service.create('admin-1', {});
      repo.rows[0]!.expiresAt = new Date(Date.now() - 1000);

      const session = await service.revokeByToken(issued.sessionToken, SESSION_REVOKE_REASONS.LOGOUT);
      expect(session).not.toBeNull();
      expect(repo.rows[0]!.revokedAt).not.toBeNull();
    });
  });

  describe('session listing', () => {
    it('marks the caller own device as current', async () => {
      const mine = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      await service.create('admin-1', { userAgent: SAFARI_IOS });

      const list = await service.list('admin-1', mine.sessionId);
      expect(list).toHaveLength(2);
      expect(list.filter((s) => s.current)).toHaveLength(1);
      expect(list.find((s) => s.current)!.id).toBe(mine.sessionId);
    });

    it('never exposes the session credential', async () => {
      await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const list = await service.list('admin-1');
      const serialised = JSON.stringify(list);
      expect(serialised).not.toContain('tokenHash');
      expect(serialised).not.toContain('prevTokenHash');
    });

    it('omits revoked and expired sessions', async () => {
      const live = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const revoked = await service.create('admin-1', { userAgent: EDGE_WINDOWS });
      const expired = await service.create('admin-1', { userAgent: SAFARI_IOS });

      await service.revoke(revoked.sessionId, SESSION_REVOKE_REASONS.LOGOUT);
      repo.rows.find((r) => r.id === expired.sessionId)!.expiresAt = new Date(Date.now() - 1000);

      const list = await service.list('admin-1');
      expect(list.map((s) => s.id)).toEqual([live.sessionId]);
    });
  });
});
