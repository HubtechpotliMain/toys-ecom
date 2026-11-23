import { describe, expect, it, vi } from 'vitest';
import { hashSync } from 'bcryptjs';
import { getTableColumns } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pg-proxy';
import { users } from '@repo/database';
import { hashToken } from '@repo/utils';
import {
  storedPhoneDigitForms,
  toIndianE164,
  validatePhone,
} from '../src/modules/auth/helpers/phone-normalizer';
import { UsersRepository } from '../src/modules/users/users.repository';
import { UsersService } from '../src/modules/users/users.service';
import { AuthService } from '../src/modules/auth/auth.service';

/**
 * Production on 2026-10-31: `users.phone` held `+91XXXXXXXXXX` (73),
 * bare 10-digit (5), `09…` (1) and `+91 XXXXX XXXXX` (1). The unique index
 * compares raw strings, so one mobile number owned three accounts and another
 * owned two. PATCH /users/me stored whatever the form sent, and register did
 * the same until 2026-09-23; OTP login looked up the exact E.164 string only,
 * so a customer stored as `9876543210` got a second account on OTP sign-in.
 */

const E164 = '+919876543210';
const PROD_SHAPES = ['+919876543210', '9876543210', '09876543210', '+91 98765 43210'];

describe('phone normaliser — the one helper every users.phone write uses', () => {
  it.each(PROD_SHAPES)('normalises the production shape %j to E.164', (raw) => {
    expect(toIndianE164(raw)).toBe(E164);
  });

  it.each(['919876543210', '+91-98765-43210', ' 98765 43210 ', '(+91) 98765 43210'])('accepts %j', (raw) => {
    expect(toIndianE164(raw)).toBe(E164);
  });

  it.each(['', '12345', '5876543210', '+1 415 555 2671', '+44 7911 123456', '0098765432101', null, undefined])(
    'rejects %j',
    (raw) => {
      expect(toIndianE164(raw)).toBeNull();
    },
  );

  it('accepts the domestic 0 prefix on the OTP path too', () => {
    expect(validatePhone('09876543210')).toEqual({ valid: true, normalized: E164 });
  });

  it('lists the digit strings a stored phone may reduce to', () => {
    expect(storedPhoneDigitForms(E164)).toEqual(['9876543210', '919876543210', '09876543210']);
    // Every production shape reduces to one of them once non-digits go.
    for (const raw of PROD_SHAPES) {
      expect(storedPhoneDigitForms(E164)).toContain(raw.replace(/\D/g, ''));
    }
  });
});

/** UsersRepository over Drizzle's proxy driver: real SQL text, scripted rows. */
function proxyRepo(responses: Array<Array<Partial<typeof users.$inferSelect>>>) {
  const columns = Object.keys(getTableColumns(users)) as Array<keyof typeof users.$inferSelect>;
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const db = drizzle(async (sql, params) => {
    calls.push({ sql, params });
    const rows = (responses.shift() ?? []).map((row) => columns.map((c) => row[c] ?? null));
    return { rows };
  });
  return { repo: new UsersRepository({ db } as never), calls };
}

describe('UsersRepository.findLiveUsersByPhone', () => {
  it('answers from the indexed exact E.164 match when there is one', async () => {
    const { repo, calls } = proxyRepo([[{ id: 'u-e164' }]]);
    const rows = await repo.findLiveUsersByPhone(E164);
    expect(rows.map((r) => r.id)).toEqual(['u-e164']);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.sql).toContain('"phone" = $1');
    expect(calls[0]!.sql).toContain('"deleted_at" is null');
    expect(calls[0]!.params).toEqual([E164, 1]);
  });

  it('falls back to legacy spellings, oldest account first, only on a miss', async () => {
    const { repo, calls } = proxyRepo([[], [{ id: 'u-old' }, { id: 'u-newer' }]]);
    const rows = await repo.findLiveUsersByPhone(E164);
    expect(rows.map((r) => r.id)).toEqual(['u-old', 'u-newer']);
    expect(calls).toHaveLength(2);
    const fallback = calls[1]!;
    expect(fallback.sql).toContain(`regexp_replace("users"."phone", '[^0-9]', '', 'g') in ($1, $2, $3)`);
    expect(fallback.sql).toContain('"deleted_at" is null');
    expect(fallback.sql).toMatch(/order by "users"\."created_at" asc/);
    expect(fallback.params).toEqual(['9876543210', '919876543210', '09876543210']);
  });
});

/** UsersService with only the repository that updateProfile touches. */
function profileService(current: Partial<typeof users.$inferSelect> | null, holders: Array<{ id: string }> = []) {
  const repo = {
    findById: vi.fn(async () => (current ? [current] : [])),
    findLiveUsersByPhone: vi.fn(async () => holders),
    updateProfile: vi.fn(async (id: string, data: Record<string, unknown>) => [{ id, firstName: null, lastName: null, avatarUrl: null, phone: current?.phone ?? null, ...data }]),
  };
  return { service: new UsersService(repo as never), repo };
}

describe('PATCH /users/me — profile phone (web and app forms)', () => {
  it.each(['9876543210', '09876543210', '+91 98765 43210'])('stores %j as E.164', async (raw) => {
    const { service, repo } = profileService({ id: 'me', email: null, phone: null });
    const res = await service.updateProfile('me', { firstName: 'Riya', phone: raw });
    expect(repo.findLiveUsersByPhone).toHaveBeenCalledWith(E164);
    expect(repo.updateProfile).toHaveBeenCalledWith('me', { firstName: 'Riya', phone: E164, phoneVerifiedAt: null });
    expect(res.phone).toBe(E164);
  });

  it('refuses a number another live account holds in any spelling, with a 409', async () => {
    const { service, repo } = profileService({ id: 'me', email: 'me@example.com', phone: null }, [{ id: 'someone-else' }]);
    await expect(service.updateProfile('me', { phone: '9876543210' })).rejects.toMatchObject({
      status: 409,
      response: { code: 'PHONE_IN_USE' },
    });
    expect(repo.updateProfile).not.toHaveBeenCalled();
  });

  it('turns a unique-index race into the same 409', async () => {
    const { service, repo } = profileService({ id: 'me', email: null, phone: null });
    repo.updateProfile.mockRejectedValueOnce(Object.assign(new Error('duplicate key'), { code: '23505' }));
    await expect(service.updateProfile('me', { phone: '9876543210' })).rejects.toMatchObject({
      status: 409,
      response: { code: 'PHONE_IN_USE' },
    });
  });

  it('rejects a number that is not an Indian mobile with a 400 and writes nothing', async () => {
    const { service, repo } = profileService({ id: 'me', email: null, phone: E164 });
    await expect(service.updateProfile('me', { phone: '12345' })).rejects.toMatchObject({
      status: 400,
      response: { code: 'PHONE_INVALID' },
    });
    expect(repo.updateProfile).not.toHaveBeenCalled();
  });

  it('leaves an unchanged number alone, even in a legacy spelling, and saves the rest', async () => {
    // A duplicate-group member re-saving their name must not hit the 409, and
    // rewriting their legacy row could collide with the E.164 holder.
    const { service, repo } = profileService({ id: 'me', email: null, phone: '9876543210' }, [{ id: 'dup' }]);
    await service.updateProfile('me', { firstName: 'Riya', phone: '+91 98765 43210' });
    expect(repo.findLiveUsersByPhone).not.toHaveBeenCalled();
    expect(repo.updateProfile).toHaveBeenCalledWith('me', { firstName: 'Riya' });
  });

  it('writes no phone when the form sends an empty one for an account without a phone', async () => {
    const { service, repo } = profileService({ id: 'me', email: 'me@example.com', phone: null });
    await service.updateProfile('me', { firstName: 'Riya', phone: '' });
    expect(repo.updateProfile).toHaveBeenCalledWith('me', { firstName: 'Riya' });
  });

  it('clears the phone to null (never "") when the account can still sign in by email', async () => {
    const { service, repo } = profileService({ id: 'me', email: 'me@example.com', phone: E164 });
    await service.updateProfile('me', { phone: '  ' });
    expect(repo.updateProfile).toHaveBeenCalledWith('me', { phone: null, phoneVerifiedAt: null });
  });

  it('refuses to clear the only sign-in identifier of a phone-only account', async () => {
    const { service, repo } = profileService({ id: 'me', email: null, phone: E164 });
    await expect(service.updateProfile('me', { phone: '' })).rejects.toMatchObject({
      status: 400,
      response: { code: 'PHONE_REQUIRED' },
    });
    expect(repo.updateProfile).not.toHaveBeenCalled();
  });

  it('does not read the account when the phone is not part of the update', async () => {
    const { service, repo } = profileService({ id: 'me', email: null, phone: '9876543210' });
    await service.updateProfile('me', { lastName: 'Sharma' });
    expect(repo.findById).not.toHaveBeenCalled();
    expect(repo.updateProfile).toHaveBeenCalledWith('me', { lastName: 'Sharma' });
  });
});

const CODE = '123456';
const META = { ip: '203.0.113.9', userAgent: 'test-agent', transport: 'cookie' as const };

function account(overrides: Partial<typeof users.$inferSelect> = {}) {
  return {
    id: 'legacy-1',
    email: null,
    roleId: 'role-1',
    firstName: null,
    lastName: null,
    status: 'active',
    lockedUntil: null,
    failedLoginAttempts: 0,
    phoneVerifiedAt: new Date('2026-09-01T00:00:00Z'),
    emailVerifiedAt: null,
    passwordHash: null,
    phone: '9876543210',
    ...overrides,
  };
}

/** AuthService wired with only what register / login / OTP sign-in touch. */
function authService(phoneHolders: unknown[]) {
  const repo = {
    findValidOtp: vi.fn(async () => [{ id: 'otp-1', attempts: 0, codeHash: hashToken(CODE) }]),
    consumeOtp: vi.fn(async () => undefined),
    findUserByEmail: vi.fn(async () => []),
    findRoleByName: vi.fn(async () => [{ id: 'role-1' }]),
    findRoleById: vi.fn(async () => [{ name: 'customer' }]),
    createUser: vi.fn(async (data: Record<string, unknown>) => [{ ...account({ id: 'new-1', phone: null }), ...data }]),
    updateUser: vi.fn(async () => undefined),
    createRefreshToken: vi.fn(async () => [{ id: 'rt-1' }]),
    createSession: vi.fn(async () => [{ id: 'sess-1' }]),
    upsertDeviceHistory: vi.fn(async () => undefined),
    logLogin: vi.fn(async () => undefined),
    getRecentLogins: vi.fn(async () => []),
    createEmailVerificationToken: vi.fn(async () => undefined),
    createPasswordResetToken: vi.fn(async () => undefined),
  };
  const usersRepo = {
    findLiveUsersByPhone: vi.fn(async () => phoneHolders),
    createPreferences: vi.fn(async () => undefined),
  };
  const tokens = {
    issueUserTokens: vi.fn(async () => ({
      accessToken: 'access',
      refreshToken: 'r'.repeat(96),
      expiresIn: 900,
      refreshTokenHash: hashToken('r'.repeat(96)),
    })),
  };
  const service = new AuthService(
    repo as never,
    tokens as never,
    { sendVerificationEmail: vi.fn(), sendPasswordResetEmail: vi.fn() } as never, // email
    {} as never, // sms
    { set: vi.fn() } as never, // redis
    { registerWorker: vi.fn() } as never, // queue
    { ensureAccount: vi.fn(async () => undefined) } as never, // loyalty
    usersRepo as never,
    {} as never, // orderNotifications
    { emit: vi.fn() } as never, // marketingEvents
    { record: vi.fn(async () => undefined) } as never, // securityAudit
    undefined,
    undefined,
    undefined,
  );
  return { service, repo, usersRepo };
}

describe('OTP sign-in looks the number up normalised', () => {
  it.each(PROD_SHAPES)('signs %j in to the account stored as 9876543210 instead of creating one', async (typed) => {
    const { service, repo, usersRepo } = authService([account()]);
    const res = await service.verifyLoginOtp({ identifier: typed, code: CODE, type: 'phone' }, META);
    expect(repo.findValidOtp).toHaveBeenCalledWith(E164, 'phone');
    expect(usersRepo.findLiveUsersByPhone).toHaveBeenCalledWith(E164);
    expect(repo.createUser).not.toHaveBeenCalled();
    expect(res.user.id).toBe('legacy-1');
  });

  it('uses the first (oldest) account when legacy spellings left several', async () => {
    const { service, repo } = authService([account({ id: 'oldest' }), account({ id: 'newer', phone: '09876543210' })]);
    const res = await service.verifyLoginOtp({ identifier: E164, code: CODE, type: 'phone' }, META);
    expect(res.user.id).toBe('oldest');
    expect(repo.createUser).not.toHaveBeenCalled();
  });

  it('creates a new phone-only account with the E.164 number when nobody holds it', async () => {
    const { service, repo } = authService([]);
    const res = await service.verifyLoginOtp({ identifier: '09876543210', code: CODE, type: 'phone' }, META);
    expect(repo.createUser).toHaveBeenCalledWith(expect.objectContaining({ phone: E164 }));
    expect(res.user.id).toBe('new-1');
  });
});

describe('register (web, app and Google/Apple sign-up)', () => {
  it('refuses a number an account already holds in a legacy spelling', async () => {
    const { service, repo, usersRepo } = authService([account()]);
    await expect(
      service.register({ phone: '98765 43210', password: 'password1', firstName: 'R', lastName: 'S' }, META),
    ).rejects.toMatchObject({ status: 409 });
    expect(usersRepo.findLiveUsersByPhone).toHaveBeenCalledWith(E164);
    expect(repo.createUser).not.toHaveBeenCalled();
  });

  it('stores the phone as E.164', async () => {
    const { service, repo } = authService([]);
    await service.register({ phone: '09876543210', password: 'password1', firstName: 'R', lastName: 'S' }, META);
    expect(repo.createUser).toHaveBeenCalledWith(expect.objectContaining({ phone: E164 }));
  });

  it('stores no phone for an OAuth sign-up, which registers with email only', async () => {
    const { service, repo, usersRepo } = authService([]);
    await service.register({ email: 'Riya@Example.com', password: 'x'.repeat(24), firstName: 'Riya', lastName: 'google' }, META);
    expect(usersRepo.findLiveUsersByPhone).not.toHaveBeenCalled();
    expect(repo.createUser).toHaveBeenCalledWith(expect.objectContaining({ email: 'riya@example.com', phone: null }));
  });
});

describe('password login and forgot-password by phone', () => {
  it('finds a legacy-spelled account for password login', async () => {
    const { service, usersRepo } = authService([account({ passwordHash: hashSync('password1', 4) })]);
    const res = await service.login({ phone: '+91 98765 43210', password: 'password1' }, META);
    expect(usersRepo.findLiveUsersByPhone).toHaveBeenCalledWith(E164);
    expect(res.user.id).toBe('legacy-1');
  });

  it('normalises before looking up a reset, and skips the lookup for junk', async () => {
    const { service, repo, usersRepo } = authService([account()]);
    await service.forgotPassword({ phone: '09876543210' });
    expect(usersRepo.findLiveUsersByPhone).toHaveBeenCalledWith(E164);
    expect(repo.createPasswordResetToken).toHaveBeenCalled();

    usersRepo.findLiveUsersByPhone.mockClear();
    const res = await service.forgotPassword({ phone: 'not-a-number' });
    expect(usersRepo.findLiveUsersByPhone).not.toHaveBeenCalled();
    expect(res.message).toMatch(/If the account exists/);
  });
});
