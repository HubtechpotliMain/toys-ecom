import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

/**
 * RFC 4648 Base32 + RFC 6238 TOTP.
 *
 * Implemented in-repo rather than pulled from `otplib` deliberately: this is
 * ~120 lines of well-specified arithmetic that every authenticator app agrees
 * on, it is covered by the RFC's own published test vectors (see
 * `totp.test.ts`), and admin second-factor verification is not somewhere we
 * want an unaudited transitive dependency tree.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  // Authenticator apps display the secret in space-separated groups and some
  // users paste it back with padding, so normalise before decoding.
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Generate a new TOTP shared secret, base32-encoded for authenticator apps. */
export function generateTotpSecret(bytes = 20): string {
  return base32Encode(randomBytes(bytes));
}

export interface TotpOptions {
  /** Seconds per step. RFC 6238 default, and what every authenticator assumes. */
  period?: number;
  digits?: number;
  algorithm?: 'sha1' | 'sha256' | 'sha512';
}

/** HOTP (RFC 4226) — the counter-based primitive TOTP is built on. */
export function generateHotp(secret: Buffer, counter: number, opts: TotpOptions = {}): string {
  const digits = opts.digits ?? 6;
  const algorithm = opts.algorithm ?? 'sha1';

  const counterBuf = Buffer.alloc(8);
  // Counters exceed 32 bits only after ~4 billion steps; write as a big-endian
  // 64-bit value via two 32-bit halves so this stays correct without BigInt.
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const digest = createHmac(algorithm, secret).update(counterBuf).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);

  return (binary % 10 ** digits).toString().padStart(digits, '0');
}

/** Current TOTP code for a base32 secret. */
export function generateTotp(
  base32Secret: string,
  atMs: number = Date.now(),
  opts: TotpOptions = {},
): string {
  const period = opts.period ?? 30;
  const counter = Math.floor(atMs / 1000 / period);
  return generateHotp(base32Decode(base32Secret), counter, opts);
}

export interface TotpVerifyOptions extends TotpOptions {
  /**
   * How many steps either side of "now" are accepted. 1 (±30s) is the standard
   * allowance for clock drift between the server and the user's phone; larger
   * windows meaningfully widen the brute-force surface.
   */
  window?: number;
  atMs?: number;
}

/**
 * Verify a TOTP code. Returns the matched step delta (0 = current step) so the
 * caller can record it, or `null` when no step in the window matches.
 *
 * The digit comparison is constant-time. Codes are short and rate-limited, so
 * this matters less than it does for secrets, but it costs nothing.
 */
export function verifyTotp(
  base32Secret: string,
  token: string,
  opts: TotpVerifyOptions = {},
): number | null {
  const digits = opts.digits ?? 6;
  const candidate = token.replace(/\s+/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(candidate)) return null;

  const period = opts.period ?? 30;
  const window = opts.window ?? 1;
  const atMs = opts.atMs ?? Date.now();
  const counter = Math.floor(atMs / 1000 / period);

  let secret: Buffer;
  try {
    secret = base32Decode(base32Secret);
  } catch {
    return null;
  }

  for (let delta = -window; delta <= window; delta++) {
    const expected = generateHotp(secret, counter + delta, opts);
    const a = Buffer.from(expected);
    const b = Buffer.from(candidate);
    if (a.length === b.length && timingSafeEqual(a, b)) return delta;
  }
  return null;
}

/**
 * Build the `otpauth://` URI an authenticator app scans.
 * `issuer` is prefixed to the label as well as passed as a parameter — that is
 * what makes Google Authenticator group the entry under the right heading.
 */
export function buildTotpUri(opts: {
  secret: string;
  accountName: string;
  issuer: string;
  digits?: number;
  period?: number;
}): string {
  const label = encodeURIComponent(`${opts.issuer}:${opts.accountName}`);
  const params = new URLSearchParams({
    secret: opts.secret,
    issuer: opts.issuer,
    algorithm: 'SHA1',
    digits: String(opts.digits ?? 6),
    period: String(opts.period ?? 30),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/**
 * Recovery codes. Formatted `xxxxx-xxxxx` from an unambiguous alphabet (no
 * 0/O/1/I/L) because these get written down and typed back by hand.
 */
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateRecoveryCode(): string {
  const bytes = randomBytes(10);
  let out = '';
  for (let i = 0; i < 10; i++) {
    if (i === 5) out += '-';
    out += RECOVERY_ALPHABET[bytes[i]! % RECOVERY_ALPHABET.length];
  }
  return out;
}

export function generateRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => generateRecoveryCode());
}

/** Normalise user input before hashing/comparing a recovery code. */
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
