import { describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import {
  resolveAppVersion,
  resolveAuthTransport,
  resolveClientPlatform,
  resolveDeviceId,
  sessionMetaFromRequest,
} from '../src/modules/auth/auth-transport';
import { AuthService } from '../src/modules/auth/auth.service';
import { hashToken } from '@repo/utils';

function req(headers: Record<string, string | string[]> = {}): Request {
  return { headers } as unknown as Request;
}

/**
 * Transport model (docs/mobile/01-mobile-architecture.md §6).
 *
 * The header can only take a delivery channel away (bearer ⇒ no cookies), so
 * the parser defaults to `cookie` for anything it does not recognise and never
 * needs to prove the caller's identity.
 */
describe('auth transport resolution', () => {
  it('defaults to cookie when the header is absent — web/admin unchanged', () => {
    expect(resolveAuthTransport(req())).toBe('cookie');
  });

  it('accepts bearer case-insensitively', () => {
    expect(resolveAuthTransport(req({ 'x-auth-transport': 'bearer' }))).toBe('bearer');
    expect(resolveAuthTransport(req({ 'x-auth-transport': 'Bearer' }))).toBe('bearer');
  });

  it('falls back to cookie for unknown or malformed values', () => {
    expect(resolveAuthTransport(req({ 'x-auth-transport': 'mobile' }))).toBe('cookie');
    expect(resolveAuthTransport(req({ 'x-auth-transport': '' }))).toBe('cookie');
    expect(resolveAuthTransport(req({ 'x-auth-transport': ['bearer', 'cookie'] }))).toBe('bearer');
  });

  it('treats platform as an enum and ignores anything else', () => {
    expect(resolveClientPlatform(req({ 'x-client-platform': 'ios' }))).toBe('ios');
    expect(resolveClientPlatform(req({ 'x-client-platform': 'ANDROID' }))).toBe('android');
    expect(resolveClientPlatform(req({ 'x-client-platform': 'mobile' }))).toBeUndefined();
    expect(resolveClientPlatform(req())).toBeUndefined();
  });

  it('validates app version and device id shapes', () => {
    expect(resolveAppVersion(req({ 'x-app-version': '1.2.3+45' }))).toBe('1.2.3+45');
    expect(resolveAppVersion(req({ 'x-app-version': '<script>' }))).toBeUndefined();
    expect(resolveDeviceId(req({ 'x-device-id': 'a1b2c3d4-e5f6' }))).toBe('a1b2c3d4-e5f6');
    expect(resolveDeviceId(req({ 'x-device-id': 'short' }))).toBeUndefined();
  });

  it('builds a session meta that carries platform data only as attribution', () => {
    const meta = sessionMetaFromRequest(
      req({
        'user-agent': 'KhilonaJunction/1.0 (Android)',
        'x-auth-transport': 'bearer',
        'x-client-platform': 'android',
        'x-app-version': '1.0.0',
        'x-device-id': 'device-12345678',
      }),
      '203.0.113.9',
    );
    expect(meta).toEqual({
      ip: '203.0.113.9',
      userAgent: 'KhilonaJunction/1.0 (Android)',
      deviceFingerprint: 'device-12345678',
      transport: 'bearer',
      platform: 'android',
      appVersion: '1.0.0',
    });
  });
});

/** Minimal AuthService wiring: only what issueSession/refresh/logout touch. */
function buildService(overrides: { sessionTransport: 'cookie' | 'bearer' }) {
  const rawRefresh = 'a'.repeat(96);
  const stored = {
    id: 'rt-1',
    userId: 'user-1',
    tokenHash: hashToken(rawRefresh),
    expiresAt: new Date(Date.now() + 86_400_000),
    createdAt: new Date(Date.now() - 1000),
    revokedAt: null,
    rotatedAt: null,
  };
  const session = { id: 'sess-1', transport: overrides.sessionTransport, clientPlatform: 'android' };
  const repo = {
    findRefreshTokenByHash: vi.fn(async () => [stored]),
    findSessionByRefreshTokenId: vi.fn(async () => [session]),
    findSessionById: vi.fn(async () => [session]),
    consumeRefreshTokenForRotation: vi.fn(async () => true),
    findUserById: vi.fn(async () => [{ id: 'user-1', email: 'u@example.com', roleId: 'role-1', firstName: 'U', lastName: 'X' }]),
    findRoleById: vi.fn(async () => [{ name: 'customer' }]),
    createRefreshToken: vi.fn(async () => [{ id: 'rt-2' }]),
    touchSession: vi.fn(async () => undefined),
    createSession: vi.fn(async () => [{ id: 'sess-new' }]),
    updateUser: vi.fn(async () => undefined),
    upsertDeviceHistory: vi.fn(async () => undefined),
    revokeAllUserTokens: vi.fn(async () => undefined),
    revokeAllSessions: vi.fn(async () => undefined),
    revokeRefreshToken: vi.fn(async () => undefined),
    revokeSessionByRefreshTokenId: vi.fn(async () => undefined),
  };
  const tokens = {
    issueUserTokens: vi.fn(async () => ({
      accessToken: 'access',
      refreshToken: 'b'.repeat(96),
      expiresIn: 900,
      refreshTokenHash: hashToken('b'.repeat(96)),
    })),
  };
  const deviceTokens = { revokeAllForUser: vi.fn(async () => undefined) };
  const securityAudit = { record: vi.fn(async () => undefined) };
  const service = new AuthService(
    repo as never,
    tokens as never,
    {} as never, // email
    {} as never, // sms (added by the phone-primary migration; omitting it shifted every later dependency)
    {} as never, // redis
    { registerWorker: vi.fn() } as never, // queue
    {} as never, // loyalty
    {} as never, // usersRepo
    {} as never, // orderNotifications
    { emit: vi.fn() } as never, // marketingEvents
    securityAudit as never,
    undefined,
    undefined,
    deviceTokens as never,
  );
  return { service, repo, tokens, deviceTokens, rawRefresh, securityAudit };
}

describe('AuthService.refresh — transport enforcement', () => {
  it('rotates a bearer session presented in the body and reports its transport', async () => {
    const { service, repo } = buildService({ sessionTransport: 'bearer' });
    const result = await service.refresh('a'.repeat(96), 'body');
    expect(result.transport).toBe('bearer');
    expect(result.accessToken).toBe('access');
    expect(repo.consumeRefreshTokenForRotation).toHaveBeenCalledWith('rt-1');
    expect(repo.revokeAllUserTokens).not.toHaveBeenCalled();
    // Rotation re-points the existing session instead of inserting a new one.
    expect(repo.touchSession).toHaveBeenCalledWith('sess-1', expect.objectContaining({ refreshTokenId: 'rt-2' }));
    expect(repo.createSession).not.toHaveBeenCalled();
  });

  it('refuses a bearer-session token that arrives as a cookie and revokes everything', async () => {
    const { service, repo, securityAudit } = buildService({ sessionTransport: 'bearer' });
    await expect(service.refresh('a'.repeat(96), 'cookie')).rejects.toThrow(/reuse detected/);
    expect(repo.revokeAllUserTokens).toHaveBeenCalledWith('user-1');
    expect(repo.revokeAllSessions).toHaveBeenCalledWith('user-1');
    // The planted token was never consumed as a legitimate rotation.
    expect(repo.consumeRefreshTokenForRotation).not.toHaveBeenCalled();
    expect(securityAudit.record).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'refresh_transport_mismatch', severity: 'high' }),
    );
  });

  it('keeps cookie sessions working from either channel (web proxy sends body, browsers send cookie)', async () => {
    const viaCookie = buildService({ sessionTransport: 'cookie' });
    const r1 = await viaCookie.service.refresh(viaCookie.rawRefresh, 'cookie');
    expect(r1.transport).toBe('cookie');
    const viaBody = buildService({ sessionTransport: 'cookie' });
    const r2 = await viaBody.service.refresh(viaBody.rawRefresh, 'body');
    expect(r2.transport).toBe('cookie');
  });
});

describe('AuthService.logout — device token hygiene', () => {
  it('logout-all revokes every device push token', async () => {
    const { service, deviceTokens } = buildService({ sessionTransport: 'bearer' });
    await service.logout('user-1');
    expect(deviceTokens.revokeAllForUser).toHaveBeenCalledWith('user-1', 'logout_all');
  });

  it('single-device logout leaves other devices registered', async () => {
    const { service, deviceTokens, rawRefresh, repo } = buildService({ sessionTransport: 'bearer' });
    await service.logout('user-1', rawRefresh);
    expect(repo.revokeRefreshToken).toHaveBeenCalledWith('rt-1');
    expect(deviceTokens.revokeAllForUser).not.toHaveBeenCalled();
  });
});
