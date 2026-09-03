import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { hashSync } from 'bcryptjs';
import { generateTotp } from '@repo/utils';
import { AdminAuthService } from '../src/modules/admin-auth/admin-auth.service';
import { AdminTwoFactorService } from '../src/modules/admin-auth/admin-2fa.service';
import { AdminTotpService } from '../src/modules/admin-auth/admin-totp.service';
import { AdminSessionService } from '../src/modules/admin-auth/admin-session.service';
import { MAX_LOGIN_ATTEMPTS, ADMIN_MAX_2FA_ATTEMPTS } from '../src/common/constants';

const PASSWORD = 'purple lantern harbour 91';
const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface AdminRecord {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  roleId: string;
  isActive: boolean;
  status: string;
  twoFactorStatus: string;
  totpSecret: string | null;
  totpEnrolledAt: Date | null;
  passwordChangedAt: Date | null;
  securityVersion: number;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  avatarUrl: string | null;
}

function makeAdmin(overrides: Partial<AdminRecord> = {}): AdminRecord {
  return {
    id: 'admin-1',
    email: 'ops@khilonajunction.com',
    passwordHash: hashSync(PASSWORD, 4),
    firstName: 'Ravi',
    lastName: 'Sharma',
    roleId: 'role-ops',
    isActive: true,
    status: 'active',
    twoFactorStatus: 'required',
    totpSecret: null,
    totpEnrolledAt: null,
    passwordChangedAt: new Date(),
    securityVersion: 1,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    avatarUrl: null,
    ...overrides,
  };
}

class FakeAuthRepo {
  admins: AdminRecord[] = [];
  loginHistory: { email: string; success: boolean; failureReason?: string }[] = [];
  roles = [{ id: 'role-ops', name: 'operations_admin' }];

  async findByEmail(email: string) {
    return this.admins.filter((a) => a.email === email.toLowerCase() && !a.deletedAt).slice(0, 1);
  }
  async findById(id: string) {
    return this.admins.filter((a) => a.id === id && !a.deletedAt).slice(0, 1);
  }
  async findRole(id: string) {
    return this.roles.filter((r) => r.id === id).slice(0, 1);
  }
  async updateAdmin(id: string, data: Partial<AdminRecord>) {
    const admin = this.admins.find((a) => a.id === id);
    if (!admin) return [];
    Object.assign(admin, data);
    return [admin];
  }
  async updateLastLogin(id: string) {
    const admin = this.admins.find((a) => a.id === id);
    if (admin) admin.lastLoginAt = new Date();
  }
  async logLogin(data: { email: string; success: boolean; failureReason?: string }) {
    this.loginHistory.push(data);
  }
  async bumpSecurityVersion(id: string) {
    const admin = this.admins.find((a) => a.id === id);
    if (admin) admin.securityVersion += 1;
    return [{ securityVersion: admin?.securityVersion ?? 1 }];
  }
}

class FakeSessionService {
  created: { adminUserId: string; mfaVerified: boolean }[] = [];
  private seq = 0;

  async create(adminUserId: string, _meta: unknown, opts: { mfaVerified?: boolean } = {}) {
    this.created.push({ adminUserId, mfaVerified: Boolean(opts.mfaVerified) });
    return {
      sessionId: `session-${++this.seq}`,
      sessionToken: `token-${this.seq}`,
      expiresAt: new Date(Date.now() + 86400000),
      ttlMs: 86400000,
      deviceLabel: 'Chrome · Windows',
      isNewDevice: true,
    };
  }
  async revokeAll() {}
  async revoke() {}
}

class FakeSecurityRepo {
  codes: { id: string; adminUserId: string; codeHash: string; usedAt: Date | null }[] = [];
  private seq = 0;
  async insertRecoveryCodes(rows: { adminUserId: string; codeHash: string }[]) {
    for (const r of rows) this.codes.push({ id: `c-${++this.seq}`, ...r, usedAt: null });
    return this.codes;
  }
  async listUnusedRecoveryCodes(adminUserId: string) {
    return this.codes.filter((c) => c.adminUserId === adminUserId && !c.usedAt);
  }
  async countUnusedRecoveryCodes(adminUserId: string) {
    return (await this.listUnusedRecoveryCodes(adminUserId)).length;
  }
  async consumeRecoveryCode(id: string) {
    const c = this.codes.find((x) => x.id === id && !x.usedAt);
    if (!c) return null;
    c.usedAt = new Date();
    return c;
  }
  async deleteRecoveryCodes(adminUserId: string) {
    this.codes = this.codes.filter((c) => c.adminUserId !== adminUserId);
  }
}

/** Minimal stand-in for TokenService — opaque, verifiable challenge tokens. */
class FakeTokenService {
  private issued = new Map<string, { sub: string; email: string; purpose: 'verify' | 'enrol' }>();
  private seq = 0;

  async issueAdminToken(admin: { id: string; securityVersion: number; sessionId?: string }) {
    return {
      accessToken: `access.${admin.id}.sv${admin.securityVersion}.${admin.sessionId ?? ''}`,
      expiresIn: 900,
    };
  }
  async issueMfaChallengeToken(admin: { id: string; email: string; purpose: 'verify' | 'enrol' }) {
    const token = `mfa-${++this.seq}`;
    this.issued.set(token, { sub: admin.id, email: admin.email, purpose: admin.purpose });
    return token;
  }
  async verifyMfaChallengeToken(token: string) {
    return this.issued.get(token) ?? null;
  }
  expire(token: string) {
    this.issued.delete(token);
  }
}

const fakeRbac = { getAdminPermissions: vi.fn().mockResolvedValue(['orders:read']) };
const fakeMail = {
  sendNewDeviceSignIn: vi.fn().mockResolvedValue(undefined),
  sendRecoveryCodeUsed: vi.fn().mockResolvedValue(undefined),
  sendTwoFactorEnabled: vi.fn().mockResolvedValue(undefined),
  sendTwoFactorReset: vi.fn().mockResolvedValue(undefined),
  sendRecoveryCodesRegenerated: vi.fn().mockResolvedValue(undefined),
};

function makeAudit() {
  const entries: { action: string; outcome?: string; reason?: string }[] = [];
  return {
    entries,
    async record(_actor: unknown, entry: { action: string; outcome?: string; reason?: string }) {
      entries.push(entry);
      return [];
    },
    recordSafe(_actor: unknown, entry: { action: string; outcome?: string; reason?: string }) {
      entries.push(entry);
    },
    async recordChange() {
      return [];
    },
  };
}

describe('admin login flow', () => {
  let repo: FakeAuthRepo;
  let sessions: FakeSessionService;
  let securityRepo: FakeSecurityRepo;
  let totp: AdminTotpService;
  let tokens: FakeTokenService;
  let audit: ReturnType<typeof makeAudit>;
  let auth: AdminAuthService;
  let twoFactor: AdminTwoFactorService;

  const meta = { ip: '203.0.113.10', userAgent: CHROME };

  beforeEach(() => {
    repo = new FakeAuthRepo();
    sessions = new FakeSessionService();
    securityRepo = new FakeSecurityRepo();
    totp = new AdminTotpService({ adminEncryptionKey: 'a'.repeat(64) } as never, securityRepo as never);
    tokens = new FakeTokenService();
    audit = makeAudit();
    Object.values(fakeMail).forEach((fn) => fn.mockClear());

    auth = new AdminAuthService(
      repo as never,
      tokens as never,
      fakeRbac as never,
      sessions as never,
      totp,
      fakeMail as never,
      audit as never,
    );
    twoFactor = new AdminTwoFactorService(
      repo as never,
      totp,
      tokens as never,
      fakeMail as never,
      sessions as never,
      auth,
      audit as never,
    );
  });

  /** Put an admin in the fully-enrolled state and return the plaintext secret. */
  function enrol(admin: AdminRecord): string {
    const enrolment = totp.createEnrolment(admin.email);
    admin.totpSecret = enrolment.encryptedSecret;
    admin.twoFactorStatus = 'enabled';
    admin.totpEnrolledAt = new Date();
    return enrolment.secret;
  }

  describe('password step', () => {
    it('never returns an access token or a session for a correct password alone', async () => {
      repo.admins.push(makeAdmin());
      const result = await auth.login('ops@khilonajunction.com', PASSWORD, meta);

      expect(result.status).toBe('mfa_setup_required');
      expect(result).not.toHaveProperty('tokens');
      expect(sessions.created).toHaveLength(0);
    });

    it('routes an enrolled admin to the verification step', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);

      const result = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      expect(result.status).toBe('mfa_required');
      expect(sessions.created).toHaveLength(0);
    });

    it('rejects a wrong password', async () => {
      repo.admins.push(makeAdmin());
      await expect(
        auth.login('ops@khilonajunction.com', 'wrong password entirely', meta),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('gives an unknown email the same error as a wrong password', async () => {
      repo.admins.push(makeAdmin());

      const unknown = await auth
        .login('nobody@khilonajunction.com', PASSWORD, meta)
        .catch((e: Error) => e);
      const wrong = await auth
        .login('ops@khilonajunction.com', 'wrong password entirely', meta)
        .catch((e: Error) => e);

      // Account enumeration: the two responses must be indistinguishable.
      expect((unknown as Error).message).toBe((wrong as Error).message);
      expect(unknown!.constructor).toBe(wrong!.constructor);
    });

    it('gives a DISABLED account the same error as a wrong password', async () => {
      repo.admins.push(makeAdmin({ status: 'disabled', isActive: false }));

      const disabled = await auth
        .login('ops@khilonajunction.com', PASSWORD, meta)
        .catch((e: Error) => e);
      expect(disabled).toBeInstanceOf(UnauthorizedException);
      expect((disabled as Error).message).toBe('Invalid email, password, or verification code');
    });

    it('rejects a suspended account', async () => {
      repo.admins.push(makeAdmin({ status: 'suspended' }));
      await expect(auth.login('ops@khilonajunction.com', PASSWORD, meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('tells an invited account to use its invitation link', async () => {
      repo.admins.push(makeAdmin({ status: 'invited' }));
      await expect(auth.login('ops@khilonajunction.com', PASSWORD, meta)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('locks the account after repeated failures', async () => {
      const admin = makeAdmin();
      repo.admins.push(admin);

      for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i++) {
        await auth.login('ops@khilonajunction.com', 'wrong password entirely', meta).catch(() => {});
      }

      expect(admin.failedLoginAttempts).toBe(MAX_LOGIN_ATTEMPTS);
      expect(admin.lockedUntil).not.toBeNull();
      await expect(auth.login('ops@khilonajunction.com', PASSWORD, meta)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('clears the failure counter once the password is accepted', async () => {
      const admin = makeAdmin({ failedLoginAttempts: 3 });
      repo.admins.push(admin);
      await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      // So a mistyped TOTP code cannot inherit a password-failure streak.
      expect(admin.failedLoginAttempts).toBe(0);
    });

    it('records every attempt in login history and the audit trail', async () => {
      repo.admins.push(makeAdmin());
      await auth.login('ops@khilonajunction.com', 'wrong password entirely', meta).catch(() => {});

      expect(repo.loginHistory).toHaveLength(1);
      expect(repo.loginHistory[0]!.success).toBe(false);
      expect(audit.entries.some((e) => e.action === 'ADMIN_LOGIN_FAILED')).toBe(true);
    });
  });

  describe('second factor', () => {
    it('issues a session only after a valid TOTP code', async () => {
      const admin = makeAdmin();
      const secret = enrol(admin);
      repo.admins.push(admin);

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      const result = await auth.verifyMfa(login.mfaToken, generateTotp(secret), meta);

      expect(result.status).toBe('authenticated');
      expect(result.tokens.accessToken).toBeTruthy();
      expect(result.tokens.sessionToken).toBeTruthy();
      expect(sessions.created).toEqual([{ adminUserId: 'admin-1', mfaVerified: true }]);
    });

    it('rejects a wrong TOTP code and issues nothing', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      await expect(auth.verifyMfa(login.mfaToken, '000000', meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(sessions.created).toHaveLength(0);
    });

    it('locks the account after repeated bad codes', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      for (let i = 0; i < ADMIN_MAX_2FA_ATTEMPTS; i++) {
        await auth.verifyMfa(login.mfaToken, '000000', meta).catch(() => {});
      }

      // A 6-digit code is ~20 bits; without this, the password holder could
      // simply walk the space.
      expect(admin.lockedUntil).not.toBeNull();
      await expect(
        auth.verifyMfa(login.mfaToken, generateTotp(enrol(admin)), meta),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects an expired MFA challenge token', async () => {
      const admin = makeAdmin();
      const secret = enrol(admin);
      repo.admins.push(admin);

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      tokens.expire(login.mfaToken);

      await expect(auth.verifyMfa(login.mfaToken, generateTotp(secret), meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('will not accept an enrolment challenge on the verification endpoint', async () => {
      // Not yet enrolled → the challenge has purpose "enrol". Presenting it to
      // the verify endpoint must not skip enrolment.
      repo.admins.push(makeAdmin());
      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);

      await expect(auth.verifyMfa(login.mfaToken, '123456', meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(sessions.created).toHaveLength(0);
    });
  });

  describe('mandatory enrolment', () => {
    it('completes enrolment and returns recovery codes exactly once', async () => {
      repo.admins.push(makeAdmin());
      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      expect(login.status).toBe('mfa_setup_required');

      const setup = await twoFactor.beginEnrolment(login.mfaToken);
      expect(setup.otpauthUri).toContain('otpauth://totp/');

      const result = await twoFactor.completeEnrolment(
        login.mfaToken,
        generateTotp(setup.secret),
        meta,
      );

      expect(result.status).toBe('authenticated');
      expect(result.recoveryCodes).toHaveLength(10);
      expect(repo.admins[0]!.twoFactorStatus).toBe('enabled');
      expect(fakeMail.sendTwoFactorEnabled).toHaveBeenCalled();
    });

    it('refuses to complete enrolment with a wrong code', async () => {
      repo.admins.push(makeAdmin());
      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      await twoFactor.beginEnrolment(login.mfaToken);

      await expect(
        twoFactor.completeEnrolment(login.mfaToken, '000000', meta),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(repo.admins[0]!.twoFactorStatus).toBe('required');
      expect(sessions.created).toHaveLength(0);
    });

    it('refuses to verify before setup has started', async () => {
      repo.admins.push(makeAdmin());
      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      await expect(
        twoFactor.completeEnrolment(login.mfaToken, '123456', meta),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuses to re-enrol an account that already has 2FA', async () => {
      // Otherwise the password alone would be enough to swap the second factor.
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      await expect(twoFactor.beginEnrolment(login.mfaToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('activates an invited account only once 2FA is live', async () => {
      const admin = makeAdmin({ status: 'invited' });
      repo.admins.push(admin);
      // Simulate acceptance having set the password and moved to active.
      admin.status = 'active';

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      const setup = await twoFactor.beginEnrolment(login.mfaToken);
      await twoFactor.completeEnrolment(login.mfaToken, generateTotp(setup.secret), meta);

      expect(admin.status).toBe('active');
      expect(admin.twoFactorStatus).toBe('enabled');
    });
  });

  describe('recovery codes at sign-in', () => {
    it('signs in with a valid recovery code and burns it', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);
      const codes = await totp.issueRecoveryCodes(admin.id);

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      const result = await auth.verifyRecoveryCode(login.mfaToken, codes[0]!, meta);

      expect(result.status).toBe('authenticated');
      expect(await totp.countRemainingRecoveryCodes(admin.id)).toBe(9);
      expect(fakeMail.sendRecoveryCodeUsed).toHaveBeenCalled();
    });

    it('refuses a reused recovery code', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);
      const codes = await totp.issueRecoveryCodes(admin.id);

      const first = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      await auth.verifyRecoveryCode(first.mfaToken, codes[0]!, meta);

      const second = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      await expect(
        auth.verifyRecoveryCode(second.mfaToken, codes[0]!, meta),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('Super Admin 2FA reset', () => {
    it('clears the authenticator, burns the codes and revokes sessions', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);
      await totp.issueRecoveryCodes(admin.id);

      const revokeAll = vi.spyOn(sessions, 'revokeAll');
      await twoFactor.resetTwoFactorFor(
        admin.id,
        { id: 'admin-super', email: 'owner@khilonajunction.com', role: 'super_admin' },
        meta,
        'Lost phone',
      );

      expect(admin.totpSecret).toBeNull();
      expect(admin.twoFactorStatus).toBe('required');
      // A reset must not leave a standing password-only bypass behind.
      expect(await totp.countRemainingRecoveryCodes(admin.id)).toBe(0);
      expect(revokeAll).toHaveBeenCalled();
      expect(admin.securityVersion).toBe(2);
      expect(audit.entries.some((e) => e.action === 'ADMIN_2FA_RESET')).toBe(true);
    });

    it('forces enrolment again at the next sign-in, never a password-only login', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);

      await twoFactor.resetTwoFactorFor(
        admin.id,
        { id: 'admin-super', email: 'owner@khilonajunction.com', role: 'super_admin' },
        meta,
      );

      const login = await auth.login('ops@khilonajunction.com', PASSWORD, meta);
      expect(login.status).toBe('mfa_setup_required');
      expect(sessions.created).toHaveLength(0);
    });
  });

  describe('session refresh', () => {
    it('rejects a refresh once the account is disabled', async () => {
      const admin = makeAdmin();
      enrol(admin);
      repo.admins.push(admin);

      const rotate = vi.fn().mockResolvedValue({
        status: 'rotated',
        sessionId: 'session-1',
        adminUserId: admin.id,
        sessionToken: 'next-token',
        expiresAt: new Date(Date.now() + 86400000),
      });
      const revoke = vi.fn();
      (auth as unknown as { sessions: unknown }).sessions = {
        rotate,
        revoke,
        touch: vi.fn(),
      } as unknown as AdminSessionService;

      admin.status = 'disabled';
      await expect(auth.refresh('some-token', meta)).rejects.toBeInstanceOf(UnauthorizedException);
      // The device session is killed, not merely refused this once.
      expect(revoke).toHaveBeenCalled();
    });
  });
});
