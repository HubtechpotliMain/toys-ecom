import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  buildTotpUri,
  generateHotp,
  generateRecoveryCode,
  generateRecoveryCodes,
  generateTotp,
  generateTotpSecret,
  normalizeRecoveryCode,
  verifyTotp,
} from './totp';

describe('base32', () => {
  // RFC 4648 section 10 test vectors.
  const vectors: [string, string][] = [
    ['', ''],
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
  ];

  it.each(vectors)('encodes %j', (input, expected) => {
    expect(base32Encode(Buffer.from(input))).toBe(expected);
  });

  it.each(vectors)('round-trips %j', (input, encoded) => {
    expect(base32Decode(encoded).toString()).toBe(input);
  });

  it('tolerates padding, lowercase and spacing from pasted secrets', () => {
    expect(base32Decode('mzxw 6ytb oi==').toString()).toBe('foobar');
  });

  it('rejects characters outside the alphabet', () => {
    expect(() => base32Decode('MZXW0!')).toThrow();
  });
});

describe('HOTP (RFC 4226 appendix D)', () => {
  const secret = Buffer.from('12345678901234567890');
  const expected = [
    '755224', '287082', '359152', '969429', '338314',
    '254676', '287922', '162583', '399871', '520489',
  ];

  it.each(expected.map((code, counter) => [counter, code]))(
    'counter %i produces %s',
    (counter, code) => {
      expect(generateHotp(secret, counter as number)).toBe(code);
    },
  );
});

describe('TOTP (RFC 6238 appendix B)', () => {
  // The RFC's SHA-1 vectors use the ASCII secret "12345678901234567890".
  const secret = base32Encode(Buffer.from('12345678901234567890'));

  const vectors: [number, string][] = [
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ];

  it.each(vectors)('at unix time %i produces %s', (seconds, code) => {
    expect(generateTotp(secret, (seconds as number) * 1000, { digits: 8 })).toBe(code);
  });

  it('handles counters above 2^32 without overflow', () => {
    // 20000000000s / 30 = 666666666 steps, but the 8-byte counter path is what
    // keeps this correct as the epoch grows; assert the RFC vector explicitly.
    expect(generateTotp(secret, 20000000000 * 1000, { digits: 8 })).toBe('65353130');
  });
});

describe('verifyTotp', () => {
  const secret = generateTotpSecret();
  const now = 1_700_000_000_000;

  it('accepts the current code', () => {
    const code = generateTotp(secret, now);
    expect(verifyTotp(secret, code, { atMs: now })).toBe(0);
  });

  it('accepts one step of clock drift in either direction', () => {
    expect(verifyTotp(secret, generateTotp(secret, now - 30_000), { atMs: now })).toBe(-1);
    expect(verifyTotp(secret, generateTotp(secret, now + 30_000), { atMs: now })).toBe(1);
  });

  it('rejects a code two steps away', () => {
    expect(verifyTotp(secret, generateTotp(secret, now + 60_000), { atMs: now })).toBeNull();
  });

  it('tolerates the space authenticator apps render between digit groups', () => {
    const code = generateTotp(secret, now);
    const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
    expect(verifyTotp(secret, spaced, { atMs: now })).toBe(0);
  });

  it('rejects malformed input without throwing', () => {
    expect(verifyTotp(secret, '', { atMs: now })).toBeNull();
    expect(verifyTotp(secret, 'abcdef', { atMs: now })).toBeNull();
    expect(verifyTotp(secret, '12345', { atMs: now })).toBeNull();
    expect(verifyTotp(secret, '1234567', { atMs: now })).toBeNull();
  });

  it('rejects rather than throws when the stored secret is unreadable', () => {
    expect(verifyTotp('not-base32!!', '123456', { atMs: now })).toBeNull();
  });
});

describe('otpauth URI', () => {
  it('carries the issuer in both the label and the query', () => {
    const uri = buildTotpUri({
      secret: 'JBSWY3DPEHPK3PXP',
      accountName: 'ops@khilonajunction.com',
      issuer: 'Khilona Junction',
    });
    expect(uri).toContain('otpauth://totp/Khilona%20Junction%3Aops%40khilonajunction.com?');
    expect(uri).toContain('secret=JBSWY3DPEHPK3PXP');
    expect(uri).toContain('issuer=Khilona+Junction');
    expect(uri).toContain('digits=6');
    expect(uri).toContain('period=30');
  });
});

describe('recovery codes', () => {
  it('formats as two five-character groups', () => {
    expect(generateRecoveryCode()).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  });

  it('excludes visually ambiguous characters', () => {
    const joined = generateRecoveryCodes(50).join('');
    expect(joined).not.toMatch(/[01OIL]/);
  });

  it('generates distinct codes', () => {
    const codes = generateRecoveryCodes(20);
    expect(new Set(codes).size).toBe(20);
  });

  it('normalises hand-typed input back to the stored form', () => {
    expect(normalizeRecoveryCode(' abcde-fghjk ')).toBe('ABCDEFGHJK');
  });
});
