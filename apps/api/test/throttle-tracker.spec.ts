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
