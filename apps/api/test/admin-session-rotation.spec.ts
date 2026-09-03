import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashToken } from '@repo/utils';
import {
  AdminSessionService,
  SESSION_REVOKE_REASONS,
} from '../src/modules/admin-auth/admin-session.service';
import { ADMIN_ROTATION_GRACE_MS, ADMIN_SESSION_TTL_MS } from '../src/common/constants';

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

    it('sets the absolute expiry 180 days out', async () => {
      const before = Date.now();
      const issued = await service.create('admin-1', {});
      const ttl = issued.expiresAt.getTime() - before;
      expect(ttl).toBeGreaterThan(ADMIN_SESSION_TTL_MS - 5_000);
      expect(ttl).toBeLessThanOrEqual(ADMIN_SESSION_TTL_MS + 5_000);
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
    it('issues a new credential and retires the old one', async () => {
      const issued = await service.create('admin-1', { userAgent: CHROME_WINDOWS });
      const result = await service.rotate(issued.sessionToken, {});

      expect(result.status).toBe('rotated');
      if (result.status !== 'rotated') throw new Error('unreachable');
      expect(result.sessionToken).not.toBe(issued.sessionToken);
      expect(result.sessionId).toBe(issued.sessionId);

      // The retired credential no longer authenticates a request.
      expect(await service.findActive(issued.sessionToken)).toBeNull();
      expect(await service.findActive(result.sessionToken)).not.toBeNull();
    });

    it('never extends the absolute 180-day expiry, however often it rotates', async () => {
      const issued = await service.create('admin-1', {});
      const originalExpiry = repo.rows[0]!.expiresAt.getTime();

      let token = issued.sessionToken;
      for (let i = 0; i < 5; i++) {
        const result = await service.rotate(token, {});
        if (result.status !== 'rotated') throw new Error(`expected rotation, got ${result.status}`);
        token = result.sessionToken;
      }

      // 180 days is a real ceiling, not an indefinitely sliding window.
      expect(repo.rows[0]!.expiresAt.getTime()).toBe(originalExpiry);
      expect(repo.rows[0]!.rotatedAt).not.toBeNull();
    });

    it('accepts a sibling request replaying the just-rotated token', async () => {
      // The realistic case: an access token expires and one page load fires
      // several API calls that all refresh with the same cookie.
      const issued = await service.create('admin-1', {});
      const winner = await service.rotate(issued.sessionToken, {});
      expect(winner.status).toBe('rotated');

      const sibling = await service.rotate(issued.sessionToken, {});
      expect(sibling.status).toBe('replayed');
      // Crucially, the session survives — this is the "randomly signed out" bug.
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('treats every sibling in a burst as a replay, not as theft', async () => {
      const issued = await service.create('admin-1', {});
      await service.rotate(issued.sessionToken, {});

      const outcomes = await Promise.all([
        service.rotate(issued.sessionToken, {}),
        service.rotate(issued.sessionToken, {}),
        service.rotate(issued.sessionToken, {}),
      ]);

      expect(outcomes.every((o) => o.status === 'replayed')).toBe(true);
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('revokes the session when the old token reappears after the grace window', async () => {
      const issued = await service.create('admin-1', {});
      const rotated = await service.rotate(issued.sessionToken, {});
      expect(rotated.status).toBe('rotated');

      // Age the rotation past the grace window: the old credential should no
      // longer exist anywhere legitimate, so its reappearance is theft.
      repo.rows[0]!.rotatedAt = new Date(Date.now() - ADMIN_ROTATION_GRACE_MS - 1000);

      const replay = await service.rotate(issued.sessionToken, {});
      expect(replay.status).toBe('revoked');
      expect(repo.rows[0]!.revokedAt).not.toBeNull();
      expect(repo.rows[0]!.revokeReason).toBe(SESSION_REVOKE_REASONS.TOKEN_REPLAY);
    });

    it('rejects a revoked session without resurrecting it', async () => {
      const issued = await service.create('admin-1', {});
      await service.revoke(issued.sessionId, SESSION_REVOKE_REASONS.LOGOUT);

      const result = await service.rotate(issued.sessionToken, {});
      expect(result.status).toBe('revoked');
    });

    it('reports an expired session as expired, never as an attack', async () => {
      const issued = await service.create('admin-1', {});
      repo.rows[0]!.expiresAt = new Date(Date.now() - 1000);

      const result = await service.rotate(issued.sessionToken, {});
      // An ordinary end-of-life must not revoke anything or raise an alarm.
      expect(result.status).toBe('expired');
      expect(repo.rows[0]!.revokedAt).toBeNull();
    });

    it('rejects a token that belongs to no session', async () => {
      const result = await service.rotate('totally-made-up-token', {});
      expect(result.status).toBe('unknown');
    });

    it('survives a genuine write race between two rotations', async () => {
      const issued = await service.create('admin-1', {});
      const [a, b] = await Promise.all([
        service.rotate(issued.sessionToken, {}),
        service.rotate(issued.sessionToken, {}),
      ]);

      const statuses = [a.status, b.status].sort();
      // Exactly one wins the compare-and-set; the other is a benign replay.
      expect(statuses).toEqual(['replayed', 'rotated']);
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
