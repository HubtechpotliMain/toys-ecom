import { describe, expect, it } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { AppThrottlerGuard } from '../src/common/guards/app-throttler.guard';

const SECRET = 's'.repeat(40);

function guard() {
  const jwt = new JwtService({ secret: SECRET });
  const g = new AppThrottlerGuard(
    { throttlers: [{ ttl: 60_000, limit: 300 }] } as never,
    {} as never,
    {} as never,
    jwt,
    { jwtAccessSecret: SECRET } as never,
  );
  return { g, jwt };
}

async function tracker(g: AppThrottlerGuard, req: Record<string, unknown>) {
  return (g as unknown as { getTracker: (r: Record<string, unknown>) => Promise<string> }).getTracker(req);
}

/**
 * Carrier-grade NAT means one IP is thousands of shoppers. Authenticated
 * customer traffic is keyed by the (verified) user id; everything else by IP.
 */
describe('AppThrottlerGuard.getTracker', () => {
  it('keys a valid customer bearer token by user id', async () => {
    const { g, jwt } = guard();
    const token = jwt.sign({ sub: 'user-1', type: 'user', email: 'u@x', role: 'customer' }, { expiresIn: '15m' });
    expect(await tracker(g, { headers: { authorization: `Bearer ${token}` }, ip: '203.0.113.1' })).toBe('user:user-1');
  });

  it('falls back to IP for anonymous requests', async () => {
    const { g } = guard();
    expect(await tracker(g, { headers: {}, ip: '203.0.113.1' })).toBe('203.0.113.1');
  });

  it('does not trust a forged, expired, or admin token as a fresh bucket', async () => {
    const { g, jwt } = guard();
    const forged = new JwtService({ secret: 'x'.repeat(40) }).sign({ sub: 'attacker', type: 'user' });
    expect(await tracker(g, { headers: { authorization: `Bearer ${forged}` }, ip: '203.0.113.1' })).toBe('203.0.113.1');
    const expired = jwt.sign({ sub: 'user-1', type: 'user' }, { expiresIn: -10 });
    expect(await tracker(g, { headers: { authorization: `Bearer ${expired}` }, ip: '203.0.113.1' })).toBe('203.0.113.1');
    const admin = jwt.sign({ sub: 'admin-1', type: 'admin' }, { expiresIn: '15m' });
    expect(await tracker(g, { headers: { authorization: `Bearer ${admin}` }, ip: '203.0.113.1' })).toBe('203.0.113.1');
  });
});

describe('AppThrottlerGuard storefront render exemption', () => {
  const KEY = 'k'.repeat(48);

  function skipFor(
    configuredKey: string | undefined,
    headers: Record<string, string>,
    method = 'GET',
    path = '/v1/products/some-toy',
  ) {
    const g = new AppThrottlerGuard(
      { throttlers: [{ ttl: 60_000, limit: 300 }] } as never,
      {} as never,
      {} as never,
      new JwtService({ secret: SECRET }),
      { jwtAccessSecret: SECRET, storefrontRenderKey: configuredKey } as never,
    );
    const req = { path, method, headers };
    const context = { switchToHttp: () => ({ getRequest: () => req }), getHandler: () => null, getClass: () => null };
    return (g as unknown as { shouldSkip: (c: unknown) => Promise<boolean> }).shouldSkip(context);
  }

  it('exempts a server-side storefront render carrying the configured key', async () => {
    expect(await skipFor(KEY, { 'x-storefront-render-key': KEY })).toBe(true);
  });

  it('still limits a request with a wrong or missing key', async () => {
    expect(await skipFor(KEY, { 'x-storefront-render-key': 'k'.repeat(47) + 'x' })).toBe(false);
    expect(await skipFor(KEY, { 'x-storefront-render-key': 'short' })).toBe(false);
    expect(await skipFor(KEY, {})).toBe(false);
  });

  it('never exempts writes (OTP sends from the login server action) or admin routes', async () => {
    const h = { 'x-storefront-render-key': KEY };
    expect(await skipFor(KEY, h, 'POST', '/v1/auth/otp/send')).toBe(false);
    expect(await skipFor(KEY, h, 'GET', '/v1/admin/auth/invitation')).toBe(false);
  });

  it('exempts nothing when no key is configured', async () => {
    expect(await skipFor(undefined, { 'x-storefront-render-key': KEY })).toBe(false);
    expect(await skipFor(undefined, { 'x-storefront-render-key': '' })).toBe(false);
  });
});

/**
 * The storefront proxy relays every shopper's browser calls from a few
 * Cloudflare egress addresses. With the render key it names the shopper's own
 * address, and the limit applies per shopper instead of to the whole site.
 */
describe('AppThrottlerGuard relayed shopper address', () => {
  const KEY = 'k'.repeat(48);

  function make(configuredKey: string | undefined) {
    return new AppThrottlerGuard(
      { throttlers: [{ ttl: 60_000, limit: 300 }] } as never,
      {} as never,
      {} as never,
      new JwtService({ secret: SECRET }),
      { jwtAccessSecret: SECRET, storefrontRenderKey: configuredKey } as never,
    );
  }

  function skip(g: AppThrottlerGuard, headers: Record<string, string>, method = 'GET') {
    const req = { path: '/v1/cart', method, headers };
    const context = { switchToHttp: () => ({ getRequest: () => req }), getHandler: () => null, getClass: () => null };
    return (g as unknown as { shouldSkip: (c: unknown) => Promise<boolean> }).shouldSkip(context);
  }

  it('keys a relayed call by the shopper address when the key is valid', async () => {
    const g = make(KEY);
    const headers = { 'x-storefront-render-key': KEY, 'x-storefront-client-ip': '49.36.10.20' };
    expect(await tracker(g, { headers, ip: '104.28.0.1' })).toBe('49.36.10.20');
    expect(await tracker(g, { headers: { ...headers, 'x-storefront-client-ip': '2401:4900::1' }, ip: '104.28.0.1' })).toBe(
      '2401:4900::1',
    );
  });

  it('ignores a client address sent without the key, with a wrong key, or malformed', async () => {
    const g = make(KEY);
    expect(await tracker(g, { headers: { 'x-storefront-client-ip': '49.36.10.20' }, ip: '104.28.0.1' })).toBe('104.28.0.1');
    expect(
      await tracker(g, {
        headers: { 'x-storefront-render-key': 'x'.repeat(48), 'x-storefront-client-ip': '49.36.10.20' },
        ip: '104.28.0.1',
      }),
    ).toBe('104.28.0.1');
    expect(
      await tracker(g, {
        headers: { 'x-storefront-render-key': KEY, 'x-storefront-client-ip': 'not-an-ip' },
        ip: '104.28.0.1',
      }),
    ).toBe('104.28.0.1');
    expect(await tracker(make(undefined), { headers: { 'x-storefront-client-ip': '49.36.10.20' }, ip: '104.28.0.1' })).toBe(
      '104.28.0.1',
    );
  });

  it('still prefers a verified customer token over the relayed address', async () => {
    const g = make(KEY);
    const token = new JwtService({ secret: SECRET }).sign({ sub: 'user-9', type: 'user' }, { expiresIn: '15m' });
    const headers = {
      authorization: `Bearer ${token}`,
      'x-storefront-render-key': KEY,
      'x-storefront-client-ip': '49.36.10.20',
    };
    expect(await tracker(g, { headers, ip: '104.28.0.1' })).toBe('user:user-9');
  });

  it('never exempts a relayed shopper call from the limit', async () => {
    const g = make(KEY);
    expect(await skip(g, { 'x-storefront-render-key': KEY, 'x-storefront-client-ip': '49.36.10.20' })).toBe(false);
    // A server render (no client address) stays exempt.
    expect(await skip(g, { 'x-storefront-render-key': KEY })).toBe(true);
  });
});
