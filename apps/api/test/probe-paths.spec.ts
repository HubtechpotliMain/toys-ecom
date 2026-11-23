import { describe, expect, it } from 'vitest';
import { isProbePath } from '../src/common/guards/probe-paths';

describe('rate-limit probe exemption', () => {
  it.each(['/v1/health', '/v1/health/live', '/v1/health/ready', '/v1/ops/metrics', '/health', '/v1/ops/health'])(
    'exempts the probe %s',
    (p) => expect(isProbePath(p)).toBe(true),
  );

  it.each([
    '/v1/products/health-kit',
    '/v1/search/health',
    '/v1/auth/otp/send/health',
    '/v1/healthy',
    '/v1/orders/track/x/ops/metrics',
  ])('does not exempt %s', (p) => expect(isProbePath(p)).toBe(false));
});
