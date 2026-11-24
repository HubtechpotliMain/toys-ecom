import { beforeEach, describe, expect, it } from 'vitest';
import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hashToken } from '@repo/utils';
import { AdminAuthGuard } from '../src/common/guards/admin-auth.guard';
import { CsrfGuard } from '../src/common/guards/csrf.guard';
import { IS_ADMIN_KEY, SKIP_CSRF_KEY } from '../src/common/decorators';
import {
  AdminSessionService,
  SESSION_REVOKE_REASONS,
} from '../src/modules/admin-auth/admin-session.service';
import { getAdminSessionPolicy } from '../src/modules/admin-auth/admin-session.policy';
import { AuthCookieService } from '../src/modules/auth/auth-cookie.service';

const POLICY = getAdminSessionPolicy({});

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
}

interface Admin {
  status: string;
  securityVersion: number;
  deletedAt: Date | null;
}

/** The session store, with the same compare-and-set semantics as the SQL. */
class FakeRepo {
  rows: Row[] = [];
  admins = new Map<string, Admin>();
  private seq = 0;

  async hasSeenDevice() {
    return true;
  }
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
    };
    this.rows.push(row);
    return [row];
  }
  private match(hash: string) {
    return this.rows.filter(
      (r) => r.tokenHash === hash || r.nextTokenHash === hash || r.prevTokenHash === hash,
    );
  }
  async findSessionByAnyHash(hash: string) {
    return this.match(hash).slice(0, 1);
  }
  async findSessionWithAdminByAnyHash(hash: string) {
    return this.match(hash)
      .slice(0, 1)
      .map((session) => {
        const admin = this.admins.get(session.adminUserId)!;
        return {
          session,
          adminStatus: admin.status,
          securityVersion: admin.securityVersion,
          deletedAt: admin.deletedAt,
        };
      });
  }
  async findSessionByIdAnyOwner(id: string) {
    return this.rows.filter((r) => r.id === id).slice(0, 1);
  }
  async issuePendingToken(id: string, current: string, pending: string | null, next: string) {
    const row = this.rows.find(
      (r) => r.id === id && r.tokenHash === current && r.nextTokenHash === pending && !r.revokedAt,
    );
    if (!row) return null;
    row.nextTokenHash = next;
    row.nextIssuedAt = new Date();
    row.lastActivityAt = new Date();
    return row;
  }
  async promotePendingToken(id: string, pending: string) {
    const row = this.rows.find((r) => r.id === id && r.nextTokenHash === pending && !r.revokedAt);
    if (!row) return null;
    row.prevTokenHash = row.tokenHash;
    row.tokenHash = pending;
    row.nextTokenHash = null;
    row.nextIssuedAt = null;
    row.rotatedAt = new Date();
    return row;
  }
  async revokeSession(id: string, reason: string) {
    const row = this.rows.find((r) => r.id === id && !r.revokedAt);
    if (row) {
      row.revokedAt = new Date();
      row.revokeReason = reason;
    }
  }
}

/** Stands in for JwtService: a "token" is just its JSON payload. */
const jwt = {
  verifyAsync: async (token: string) => {
    const payload = JSON.parse(token) as { exp?: number };
    if (payload.exp && payload.exp < Date.now()) throw new Error('jwt expired');
    return payload;
  },
};

function accessToken(sub: string, sid: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ sub, email: `${sub}@example.test`, role: 'admin', type: 'admin', sv: 1, sid, ...extra });
}

function httpContext(
  req: Record<string, unknown>,
  metadata: Record<string, unknown> = { [IS_ADMIN_KEY]: true },
): ExecutionContext {
  const handler = () => undefined;
  for (const [key, value] of Object.entries(metadata)) Reflect.defineMetadata(key, value, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('AdminAuthGuard with confirmed rotation', () => {
  let repo: FakeRepo;
  let sessions: AdminSessionService;
  let guard: AdminAuthGuard;

  const request = (token: string, cookie?: string) => ({
    headers: { authorization: `Bearer ${token}` },
    cookies: cookie ? { [AuthCookieService.ADMIN_REFRESH_COOKIE]: cookie } : {},
  });
  const allow = (token: string, cookie?: string) =>
    guard.canActivate(httpContext(request(token, cookie)));

  async function signIn(adminId: string) {
    if (!repo.admins.has(adminId)) {
      repo.admins.set(adminId, { status: 'active', securityVersion: 1, deletedAt: null });
    }
    const issued = await sessions.create(adminId, {}, { mfaVerified: true });
    return { cookie: issued.sessionToken, token: accessToken(adminId, issued.sessionId), id: issued.sessionId };
  }

  async function refresh(cookie: string) {
    const outcome = await sessions.rotate(cookie, {});
    if (outcome.status !== 'rotated') throw new Error(`expected rotation, got ${outcome.status}`);
    return outcome.sessionToken;
  }

  beforeEach(() => {
    repo = new FakeRepo();
    sessions = new AdminSessionService(repo as never);
    guard = new AdminAuthGuard(
      jwt as never,
      { jwtAdminSecret: 'test-secret' } as never,
      new Reflector(),
      repo as never,
      sessions,
    );
  });

  it('accepts a valid token with its session cookie', async () => {
    const admin = await signIn('admin-1');
    await expect(allow(admin.token, admin.cookie)).resolves.toBe(true);
  });

  it('rejects a request with no session cookie, even with a valid token', async () => {
    const admin = await signIn('admin-1');
    await expect(allow(admin.token)).rejects.toThrow('Admin session cookie required');
  });

  it('promotes the successor cookie the first time the browser presents it', async () => {
    const admin = await signIn('admin-1');
    const next = await refresh(admin.cookie);

    await expect(allow(admin.token, next)).resolves.toBe(true);

    expect(repo.rows[0]!.tokenHash).toBe(hashToken(next));
    expect(repo.rows[0]!.prevTokenHash).toBe(hashToken(admin.cookie));
    expect(repo.rows[0]!.nextTokenHash).toBeNull();
  });

  it('keeps working when the refresh response never reached the browser', async () => {
    const admin = await signIn('admin-1');
    await refresh(admin.cookie); // the Set-Cookie for this is lost in transit

    // The browser still holds the original cookie, hours later.
    repo.rows[0]!.nextIssuedAt = new Date(Date.now() - 3 * 60 * 60 * 1000);
    await expect(allow(admin.token, admin.cookie)).resolves.toBe(true);
    expect(repo.rows[0]!.revokedAt).toBeNull();
  });

  it('accepts a request that left the browser just before the cookie rotated', async () => {
    const admin = await signIn('admin-1');
    const next = await refresh(admin.cookie);
    await allow(admin.token, next);

    // An upload that was already in flight carries the retired cookie.
    await expect(allow(admin.token, admin.cookie)).resolves.toBe(true);
  });

  it('rejects the retired cookie once the grace window has passed, and ends that session', async () => {
    const admin = await signIn('admin-1');
    const next = await refresh(admin.cookie);
    await allow(admin.token, next);
    repo.rows[0]!.rotatedAt = new Date(Date.now() - POLICY.rotationGraceMs - 1000);

    await expect(allow(admin.token, admin.cookie)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repo.rows[0]!.revokeReason).toBe(SESSION_REVOKE_REASONS.TOKEN_REPLAY);
    // The other holder of the session is locked out as well.
    await expect(allow(admin.token, next)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('denies access the moment a session is revoked', async () => {
    const admin = await signIn('admin-1');
    await sessions.revoke(admin.id, SESSION_REVOKE_REASONS.ADMIN_REVOKED);

    await expect(allow(admin.token, admin.cookie)).rejects.toThrow('Admin session expired or revoked');
    // And it cannot be refreshed back to life.
    expect((await sessions.rotate(admin.cookie, {})).status).toBe('revoked');
  });

  it('leaves other staff signed in when one member signs out', async () => {
    const priya = await signIn('priya');
    const rahul = await signIn('rahul');
    const rahulPhone = await signIn('rahul');

    await sessions.revokeByToken(priya.cookie, SESSION_REVOKE_REASONS.LOGOUT);

    await expect(allow(priya.token, priya.cookie)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(allow(rahul.token, rahul.cookie)).resolves.toBe(true);
    await expect(allow(rahulPhone.token, rahulPhone.cookie)).resolves.toBe(true);
  });

  it('signing out one device leaves the same admin other device signed in', async () => {
    const laptop = await signIn('rahul');
    const phone = await signIn('rahul');

    await sessions.revokeByToken(laptop.cookie, SESSION_REVOKE_REASONS.LOGOUT);

    await expect(allow(phone.token, phone.cookie)).resolves.toBe(true);
  });

  it('requires sign-in again after the absolute lifetime', async () => {
    const admin = await signIn('admin-1');
    repo.rows[0]!.createdAt = new Date(Date.now() - POLICY.absoluteTtlMs - 1000);

    await expect(allow(admin.token, admin.cookie)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(await sessions.rotate(admin.cookie, {})).toEqual({ status: 'expired', reason: 'absolute' });
  });

  it('requires sign-in again after the idle window', async () => {
    const admin = await signIn('admin-1');
    repo.rows[0]!.lastActivityAt = new Date(Date.now() - POLICY.idleTtlMs - 1000);

    await expect(allow(admin.token, admin.cookie)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a forged or unknown session cookie', async () => {
    const admin = await signIn('admin-1');
    await expect(allow(admin.token, 'not-a-real-session-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(await sessions.rotate('not-a-real-session-token', {})).toEqual({ status: 'unknown' });
  });

  it('rejects one admin token paired with another admin cookie', async () => {
    const priya = await signIn('priya');
    const rahul = await signIn('rahul');
    await expect(allow(priya.token, rahul.cookie)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token replayed alongside a different device session of the same admin', async () => {
    const laptop = await signIn('rahul');
    const phone = await signIn('rahul');
    await expect(allow(laptop.token, phone.cookie)).rejects.toThrow('Admin session mismatch');
  });

  it('rejects a token minted before a role or password change', async () => {
    const admin = await signIn('admin-1');
    repo.admins.get('admin-1')!.securityVersion = 2;
    await expect(allow(admin.token, admin.cookie)).rejects.toThrow('Admin credentials changed');
  });

  it('rejects a disabled account immediately', async () => {
    const admin = await signIn('admin-1');
    repo.admins.get('admin-1')!.status = 'disabled';
    await expect(allow(admin.token, admin.cookie)).rejects.toThrow('no longer active');
  });

  it('rejects an expired access token so the client must refresh', async () => {
    const admin = await signIn('admin-1');
    const expired = accessToken('admin-1', admin.id, { exp: Date.now() - 1000 });
    await expect(allow(expired, admin.cookie)).rejects.toThrow('Invalid or expired admin token');
  });
});

describe('CsrfGuard', () => {
  const guard = new CsrfGuard(new Reflector());
  const post = (cookies: Record<string, string>, headers: Record<string, string> = {}) => ({
    method: 'POST',
    cookies,
    headers,
  });

  it('still rejects a mutating admin request without the CSRF header', () => {
    expect(() =>
      guard.canActivate(httpContext(post({ admin_refresh_token: 's', csrf_token: 'c' }), {})),
    ).toThrow(ForbiddenException);
  });

  it('accepts a matching header and cookie', () => {
    expect(
      guard.canActivate(
        httpContext(post({ admin_refresh_token: 's', csrf_token: 'c' }, { 'x-csrf-token': 'c' }), {}),
      ),
    ).toBe(true);
  });

  it('lets the refresh route through so a browser that lost its CSRF cookie can recover', () => {
    expect(
      guard.canActivate(
        httpContext(post({ admin_refresh_token: 's' }), { [SKIP_CSRF_KEY]: true }),
      ),
    ).toBe(true);
  });

  it('does not extend that exemption to any other route', () => {
    expect(() => guard.canActivate(httpContext(post({ admin_refresh_token: 's' }), {}))).toThrow(
      'CSRF validation failed',
    );
  });
});

describe('AuthCookieService', () => {
  function recorder() {
    const cleared: Array<{ name: string; options: Record<string, unknown> }> = [];
    const set: Array<{ name: string; options: Record<string, unknown> }> = [];
    const res = {
      clearCookie: (name: string, options: Record<string, unknown>) => cleared.push({ name, options }),
      cookie: (name: string, _value: string, options: Record<string, unknown>) => set.push({ name, options }),
    };
    return { res, cleared, set };
  }

  it('sets the session cookie HttpOnly, Secure, SameSite=Lax and domain-scoped', () => {
    const cookies = new AuthCookieService({ cookieDomain: '.khilonajunction.com', isProduction: true } as never);
    const { res, set } = recorder();

    cookies.setAdminRefreshCookie(res as never, 'token', 60_000);

    const session = set.find((c) => c.name === 'admin_refresh_token')!;
    expect(session.options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      domain: '.khilonajunction.com',
      maxAge: 60_000,
    });
    // The CSRF cookie must stay readable by the admin app.
    expect(set.find((c) => c.name === 'csrf_token')!.options.httpOnly).toBe(false);
  });

  it('clears the session cookie on the domain it was set on', () => {
    const cookies = new AuthCookieService({ cookieDomain: '.khilonajunction.com', isProduction: true } as never);
    const { res, cleared } = recorder();

    cookies.clearAdminCookies(res as never);

    expect(cleared).toContainEqual({
      name: 'admin_refresh_token',
      options: { path: '/', domain: '.khilonajunction.com' },
    });
    // Also the host-only form, for cookies written before the domain was set.
    expect(cleared).toContainEqual({ name: 'admin_refresh_token', options: { path: '/' } });
  });

  it('does not delete the shared CSRF cookie when an admin signs out', () => {
    const cookies = new AuthCookieService({ cookieDomain: '.khilonajunction.com', isProduction: true } as never);
    const { res, cleared } = recorder();

    cookies.clearAdminCookies(res as never);

    expect(cleared.some((c) => c.name === 'csrf_token')).toBe(false);
  });
});
