import { describe, expect, it } from 'vitest';
import {
  ADMIN_ACCESS_TOKEN_EXPIRES_IN,
  ADMIN_INVITATION_TTL_MS,
  ADMIN_MAX_2FA_ATTEMPTS,
  ADMIN_PASSWORD_RESET_TTL_MS,
  ADMIN_RECOVERY_CODE_COUNT,
  ADMIN_STEP_UP_TTL_MS,
  MAX_LOGIN_ATTEMPTS,
} from '../src/common/constants';
import {
  ADMIN_PASSWORD_MAX_LENGTH,
  ADMIN_PASSWORD_MIN_LENGTH,
  checkAdminPassword,
  firstPasswordError,
} from '../src/modules/admin-auth/admin-password.policy';
import { maskIp, parseClient } from '../src/modules/admin-auth/admin-device.util';
import {
  diffAuditValues,
  isSensitiveKey,
  redactAuditValue,
  REDACTED,
} from '../src/modules/audit/audit-redaction';
import { AdminSessionService } from '../src/modules/admin-auth/admin-session.service';
import {
  getAdminSessionPolicy,
  sessionEndOfLife,
} from '../src/modules/admin-auth/admin-session.policy';

const DAY = 24 * 60 * 60 * 1000;

describe('admin session policy', () => {
  it('defaults to a 90-day absolute lifetime and a 30-day idle window', () => {
    const policy = getAdminSessionPolicy({});
    expect(policy.absoluteTtlMs).toBe(90 * DAY);
    expect(policy.idleTtlMs).toBe(30 * DAY);
  });

  it('reads the lifetimes from the environment', () => {
    const policy = getAdminSessionPolicy({
      ADMIN_SESSION_ABSOLUTE_DAYS: '45',
      ADMIN_SESSION_IDLE_DAYS: '7',
      ADMIN_SESSION_ROTATION_GRACE_SECONDS: '30',
    });
    expect(policy.absoluteTtlMs).toBe(45 * DAY);
    expect(policy.idleTtlMs).toBe(7 * DAY);
    expect(policy.rotationGraceMs).toBe(30_000);
  });

  it('never lets a typo configure a permanent or zero-length session', () => {
    for (const bad of ['0', '-5', '100000', 'forever', 'NaN', '']) {
      const policy = getAdminSessionPolicy({
        ADMIN_SESSION_ABSOLUTE_DAYS: bad,
        ADMIN_SESSION_IDLE_DAYS: bad,
        ADMIN_SESSION_ROTATION_GRACE_SECONDS: bad,
      });
      expect(policy.absoluteTtlMs).toBe(90 * DAY);
      expect(policy.idleTtlMs).toBe(30 * DAY);
      expect(policy.rotationGraceMs).toBe(60_000);
    }
  });

  it('caps the idle window at the absolute lifetime', () => {
    const policy = getAdminSessionPolicy({
      ADMIN_SESSION_ABSOLUTE_DAYS: '10',
      ADMIN_SESSION_IDLE_DAYS: '30',
    });
    expect(policy.idleTtlMs).toBe(10 * DAY);
  });

  it('ends a session at whichever bound comes first', () => {
    const policy = getAdminSessionPolicy({});
    const now = Date.now();
    const fresh = {
      createdAt: new Date(now - DAY),
      lastActivityAt: new Date(now - 60_000),
      expiresAt: new Date(now + 89 * DAY),
    };
    expect(sessionEndOfLife(fresh, policy, now)).toBeNull();

    // Used yesterday, but signed in 91 days ago: the absolute ceiling wins.
    expect(
      sessionEndOfLife({ ...fresh, createdAt: new Date(now - 91 * DAY) }, policy, now),
    ).toBe('absolute');

    // Well inside the ceiling, but untouched for 31 days.
    expect(
      sessionEndOfLife({ ...fresh, lastActivityAt: new Date(now - 31 * DAY) }, policy, now),
    ).toBe('idle');
  });

  it('applies a shortened ceiling to sessions issued under a longer one', () => {
    const policy = getAdminSessionPolicy({});
    const now = Date.now();
    // Issued under the old 180-day policy, 100 days ago, still in daily use.
    const legacy = {
      createdAt: new Date(now - 100 * DAY),
      lastActivityAt: new Date(now - 60_000),
      expiresAt: new Date(now + 80 * DAY),
    };
    expect(sessionEndOfLife(legacy, policy, now)).toBe('absolute');
  });

  it('keeps the access token short-lived so stale privileges expire in minutes', () => {
    expect(ADMIN_ACCESS_TOKEN_EXPIRES_IN).toBe('15m');
  });

  it('makes the access token far shorter than the session it belongs to', () => {
    // The whole design rests on this inequality: long session, short token.
    expect(15 * 60 * 1000).toBeLessThan(getAdminSessionPolicy({}).idleTtlMs / 1000);
  });

  it('keeps the rotation grace window narrow', () => {
    // Wide enough for the sibling requests of one page load, far too narrow to
    // be a useful window for replaying a stolen token. It cannot be configured
    // past five minutes.
    expect(getAdminSessionPolicy({}).rotationGraceMs).toBe(60_000);
    expect(
      getAdminSessionPolicy({ ADMIN_SESSION_ROTATION_GRACE_SECONDS: '3600' }).rotationGraceMs,
    ).toBe(60_000);
  });

  it('expires step-up re-authentication after five minutes', () => {
    expect(ADMIN_STEP_UP_TTL_MS).toBe(5 * 60 * 1000);
  });

  it('expires invitations and reset links quickly', () => {
    expect(ADMIN_INVITATION_TTL_MS).toBe(72 * 3600_000);
    expect(ADMIN_PASSWORD_RESET_TTL_MS).toBe(3600_000);
    expect(ADMIN_PASSWORD_RESET_TTL_MS).toBeLessThan(ADMIN_INVITATION_TTL_MS);
  });

  it('locks 2FA at least as aggressively as passwords', () => {
    // A 6-digit code is ~20 bits; without this an attacker holding the password
    // could walk the whole space.
    expect(ADMIN_MAX_2FA_ATTEMPTS).toBeLessThanOrEqual(MAX_LOGIN_ATTEMPTS);
  });

  it('issues a usable number of recovery codes', () => {
    expect(ADMIN_RECOVERY_CODE_COUNT).toBeGreaterThanOrEqual(8);
  });
});

describe('AdminSessionService.hasFreshStepUp', () => {
  it('rejects a session that has never stepped up', () => {
    expect(AdminSessionService.hasFreshStepUp(null)).toBe(false);
    expect(AdminSessionService.hasFreshStepUp(undefined)).toBe(false);
  });

  it('accepts a step-up inside the window', () => {
    expect(AdminSessionService.hasFreshStepUp(new Date(Date.now() - 60_000))).toBe(true);
  });

  it('rejects a step-up that has aged out', () => {
    const stale = new Date(Date.now() - ADMIN_STEP_UP_TTL_MS - 1000);
    expect(AdminSessionService.hasFreshStepUp(stale)).toBe(false);
  });
});

describe('admin password policy', () => {
  const context = { email: 'ravi.sharma@khilonajunction.com', firstName: 'Ravi', lastName: 'Sharma' };

  it('accepts a reasonable passphrase', () => {
    expect(checkAdminPassword('purple lantern harbour 91', context).ok).toBe(true);
  });

  it('requires at least 12 characters', () => {
    expect(ADMIN_PASSWORD_MIN_LENGTH).toBe(12);
    expect(checkAdminPassword('Short1!', context).ok).toBe(false);
  });

  it('allows long passwords so password managers are usable', () => {
    expect(ADMIN_PASSWORD_MAX_LENGTH).toBeGreaterThanOrEqual(64);
    expect(checkAdminPassword('x'.repeat(64) + 'Qz7!m', context).ok).toBe(true);
  });

  it('rejects a password longer than the maximum', () => {
    expect(checkAdminPassword('a1B!'.repeat(40), context).ok).toBe(false);
  });

  it('rejects common passwords regardless of decoration', () => {
    expect(checkAdminPassword('Password123!', context).ok).toBe(false);
    expect(checkAdminPassword('admin-123', context).ok).toBe(false);
    expect(checkAdminPassword('Khilona-Junction', context).ok).toBe(false);
  });

  it('rejects passwords containing the account name or email local part', () => {
    expect(checkAdminPassword('ravi-sharma-lantern-9', context).ok).toBe(false);
    expect(checkAdminPassword('sharma is my surname', context).ok).toBe(false);
  });

  it('rejects long keyboard and alphabetical runs', () => {
    expect(checkAdminPassword('qwertyuiop-lantern', context).ok).toBe(false);
    expect(checkAdminPassword('abcdefgh-lantern-2', context).ok).toBe(false);
    expect(checkAdminPassword('9876543210-lantern', context).ok).toBe(false);
  });

  it('rejects a single repeated character', () => {
    expect(checkAdminPassword('aaaaaaaaaaaaaaaa', context).ok).toBe(false);
  });

  it('does not impose composition rules that make passwords worse', () => {
    // No uppercase, no digit, no symbol — and that is fine, because it is long
    // and unpredictable. NIST SP 800-63B explicitly recommends against
    // composition rules.
    expect(checkAdminPassword('correct horse battery staple', context).ok).toBe(true);
  });

  it('reports the first problem for the UI', () => {
    expect(firstPasswordError('short', context)).toContain('at least 12');
    expect(firstPasswordError('purple lantern harbour 91', context)).toBeNull();
  });

  it('tolerates a missing context', () => {
    expect(checkAdminPassword('purple lantern harbour 91').ok).toBe(true);
  });
});

describe('device labelling', () => {
  it('identifies Chrome on Windows', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(parseClient(ua)).toMatchObject({ clientName: 'Chrome', clientOs: 'Windows' });
  });

  it('prefers Edge over the Chrome token Edge also sends', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
    expect(parseClient(ua).clientName).toBe('Edge');
  });

  it('identifies Safari on iOS', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
    expect(parseClient(ua)).toMatchObject({ clientName: 'Safari', clientOs: 'iOS' });
  });

  it('identifies Chrome on Android', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    expect(parseClient(ua)).toMatchObject({ clientName: 'Chrome', clientOs: 'Android' });
  });

  it('degrades gracefully with no user agent', () => {
    expect(parseClient(undefined).deviceLabel).toBe('Unknown device');
    expect(parseClient('').deviceLabel).toBe('Unknown device');
  });

  it('never exceeds the stored column widths', () => {
    const long = `Mozilla/5.0 ${'x'.repeat(5000)} Chrome/131.0.0.0`;
    const parsed = parseClient(long);
    expect(parsed.clientName.length).toBeLessThanOrEqual(80);
    expect(parsed.clientOs.length).toBeLessThanOrEqual(80);
    expect(parsed.deviceLabel.length).toBeLessThanOrEqual(120);
  });
});

describe('IP masking for security emails', () => {
  it('drops the final IPv4 octet', () => {
    expect(maskIp('203.0.113.42')).toBe('203.0.113.x');
  });

  it('truncates IPv6 to its first two groups', () => {
    expect(maskIp('2001:db8:85a3:0:0:8a2e:370:7334')).toBe('2001:db8:…');
  });

  it('handles a missing address', () => {
    expect(maskIp(undefined)).toBe('unknown location');
  });
});

describe('audit redaction', () => {
  it('recognises credential-bearing keys', () => {
    for (const key of [
      'password',
      'passwordHash',
      'newPassword',
      'totpSecret',
      'recoveryCode',
      'recovery_codes',
      'accessToken',
      'refreshToken',
      'apiKey',
      'CASHFREE_SECRET_KEY',
      'webhookSecret',
      'authorization',
      'otp',
      'cvv',
      'signature',
    ]) {
      expect(isSensitiveKey(key), `${key} should be redacted`).toBe(true);
    }
  });

  it('keeps benign keys that merely contain a sensitive substring', () => {
    for (const key of ['sessionId', 'session_count', 'authMethod', 'twoFactorStatus']) {
      expect(isSensitiveKey(key), `${key} should be kept`).toBe(false);
    }
  });

  it('redacts nested secrets anywhere in the payload', () => {
    const out = redactAuditValue({
      email: 'ops@khilonajunction.com',
      account: { password: 'hunter2', profile: { totpSecret: 'JBSWY3DPEHPK3PXP', city: 'Delhi' } },
    }) as Record<string, Record<string, unknown>>;

    expect(out.email).toBe('ops@khilonajunction.com');
    expect(out.account!.password).toBe(REDACTED);
    const profile = out.account!.profile as Record<string, unknown>;
    expect(profile.totpSecret).toBe(REDACTED);
    // Redaction is per-key, so harmless siblings survive and the record stays useful.
    expect(profile.city).toBe('Delhi');
  });

  it('redacts a whole subtree when the CONTAINER key is itself sensitive', () => {
    // `credentials` matches the deny-list, so nothing beneath it is inspected
    // or stored. Coarser than per-field redaction, and deliberately so.
    const out = redactAuditValue({
      credentials: { password: 'hunter2', username: 'ravi' },
    }) as Record<string, unknown>;
    expect(out.credentials).toBe(REDACTED);
    expect(JSON.stringify(out)).not.toContain('hunter2');
  });

  it('never lets a raw secret survive a full-object dump', () => {
    const serialised = JSON.stringify(
      redactAuditValue({ password: 'hunter2', token: 'abc123', apiKey: 'sk-live-xyz' }),
    );
    expect(serialised).not.toContain('hunter2');
    expect(serialised).not.toContain('abc123');
    expect(serialised).not.toContain('sk-live-xyz');
  });

  it('truncates oversized strings and arrays instead of storing them whole', () => {
    const longString = redactAuditValue('x'.repeat(5000)) as string;
    expect(longString.length).toBeLessThan(5000);
    expect(longString).toContain('[truncated]');

    const bigArray = redactAuditValue(Array.from({ length: 500 }, (_, i) => i)) as unknown[];
    expect(bigArray.length).toBeLessThanOrEqual(101);
  });

  it('stops recursing on deeply nested structures', () => {
    let deep: Record<string, unknown> = { value: 1 };
    for (let i = 0; i < 20; i++) deep = { nested: deep };
    expect(() => JSON.stringify(redactAuditValue(deep))).not.toThrow();
  });

  it('diffs only the fields that changed', () => {
    const { oldValues, newValues } = diffAuditValues(
      { roleId: 'a', email: 'x@y.z', status: 'active' },
      { roleId: 'b', email: 'x@y.z', status: 'active' },
    );
    expect(oldValues).toEqual({ roleId: 'a' });
    expect(newValues).toEqual({ roleId: 'b' });
  });

  it('redacts sensitive fields inside a diff', () => {
    const { oldValues, newValues } = diffAuditValues(
      { passwordHash: 'old-hash' },
      { passwordHash: 'new-hash' },
    );
    expect(oldValues).toEqual({ passwordHash: REDACTED });
    expect(newValues).toEqual({ passwordHash: REDACTED });
  });

  it('returns null diffs when nothing changed', () => {
    const { oldValues, newValues } = diffAuditValues({ a: 1 }, { a: 1 });
    expect(oldValues).toBeNull();
    expect(newValues).toBeNull();
  });
});
