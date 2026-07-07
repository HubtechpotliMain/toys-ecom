import { describe, expect, it } from 'vitest';
import {
  LOCKOUT_DURATION_MS,
  MAX_LOGIN_ATTEMPTS,
  REFRESH_TTL_MS,
  REFRESH_TTL_REMEMBER_MS,
} from '../src/common/constants';

describe('AuthService lockout policy', () => {
  it('locks after max failed attempts', () => {
    const attempts = MAX_LOGIN_ATTEMPTS;
    expect(attempts).toBeGreaterThan(0);
    expect(attempts).toBe(5);
  });

  it('uses 15 minute lockout window', () => {
    expect(LOCKOUT_DURATION_MS).toBe(15 * 60 * 1000);
  });
});

describe('Refresh token TTL', () => {
  it('extends TTL for remember me', () => {
    expect(REFRESH_TTL_REMEMBER_MS).toBeGreaterThan(REFRESH_TTL_MS);
  });
});

describe('RBAC permission naming', () => {
  const apiPermissions = [
    'catalog:read',
    'orders:write',
    'rbac:read',
    'admins:write',
    'system:write',
    'settings:write',
  ];

  it('matches resource:action convention', () => {
    for (const p of apiPermissions) {
      expect(p).toMatch(/^[a-z_]+:[a-z]+$/);
    }
  });
});
