import { describe, expect, it } from 'vitest';
import { MAX_LOGIN_ATTEMPTS, LOCKOUT_DURATION_MS } from '../src/common/constants';

describe('auth constants', () => {
  it('defines lockout threshold', () => {
    expect(MAX_LOGIN_ATTEMPTS).toBe(5);
    expect(LOCKOUT_DURATION_MS).toBe(15 * 60 * 1000);
  });
});

describe('RBAC permission format', () => {
  const permissions = ['catalog:read', 'rbac:write', 'admins:write'];

  it('uses resource:action format', () => {
    for (const p of permissions) {
      expect(p).toMatch(/^[a-z]+:[a-z]+$/);
    }
  });
});
