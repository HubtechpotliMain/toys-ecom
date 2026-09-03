/**
 * Admin password policy, following NIST SP 800-63B rather than the older
 * "one upper, one digit, one symbol, change every 90 days" school:
 *
 *   * length is the control that matters — 12 minimum;
 *   * a generous maximum (128) so password managers and passphrases work;
 *   * screen against known-weak values instead of imposing composition rules
 *     that push people toward `Password1!`;
 *   * no forced periodic rotation.
 *
 * The blocklist is intentionally small and targeted. A full breached-password
 * corpus belongs behind an API (HaveIBeenPwned's k-anonymity range endpoint)
 * and is noted as a follow-up; blocking the handful of passwords that actually
 * show up in credential-stuffing lists against admin panels covers the
 * realistic case without a network dependency on the login path.
 */

export const ADMIN_PASSWORD_MIN_LENGTH = 12;
export const ADMIN_PASSWORD_MAX_LENGTH = 128;

/** Lowercased, punctuation-stripped forms that are rejected outright. */
const WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'passw0rd',
  'admin',
  'admin123',
  'administrator',
  'letmein',
  'welcome',
  'welcome1',
  'qwerty',
  'qwerty123',
  'iloveyou',
  'monkey',
  'dragon',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'superman',
  'trustno1',
  'changeme',
  'secret',
  'test123',
  'khilona',
  'khilonajunction',
  'toyecom',
]);

const SEQUENTIAL = [
  '0123456789',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
];

export interface PasswordCheckContext {
  email?: string;
  firstName?: string;
  lastName?: string;
}

export interface PasswordCheckResult {
  ok: boolean;
  errors: string[];
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** True when the password contains a run of 5+ sequential/keyboard-adjacent chars. */
function hasLongSequence(lower: string): boolean {
  for (const row of SEQUENTIAL) {
    for (let i = 0; i + 5 <= row.length; i++) {
      const chunk = row.slice(i, i + 5);
      if (lower.includes(chunk) || lower.includes([...chunk].reverse().join(''))) return true;
    }
  }
  return false;
}

export function checkAdminPassword(
  password: string,
  context: PasswordCheckContext = {},
): PasswordCheckResult {
  const errors: string[] = [];

  if (password.length < ADMIN_PASSWORD_MIN_LENGTH) {
    errors.push(`Password must be at least ${ADMIN_PASSWORD_MIN_LENGTH} characters.`);
  }
  if (password.length > ADMIN_PASSWORD_MAX_LENGTH) {
    errors.push(`Password must be ${ADMIN_PASSWORD_MAX_LENGTH} characters or fewer.`);
  }
  if (password !== password.trim()) {
    errors.push('Password must not start or end with a space.');
  }

  const normalized = normalize(password);
  const lower = password.toLowerCase();

  if (WEAK_PASSWORDS.has(normalized)) {
    errors.push('That password is too common. Choose something unique to this account.');
  }

  // A single repeated character, however long, is not a passphrase.
  if (/^(.)\1+$/.test(password)) {
    errors.push('Password must not be a single repeated character.');
  }

  if (hasLongSequence(lower)) {
    errors.push('Password must not contain a long keyboard or alphabetical sequence.');
  }

  // Personal identifiers are the first thing an attacker tries.
  const identifiers = [
    context.email?.split('@')[0],
    context.firstName,
    context.lastName,
  ]
    .filter((v): v is string => Boolean(v && v.length >= 3))
    .map(normalize);

  if (identifiers.some((identifier) => normalized.includes(identifier))) {
    errors.push('Password must not contain your name or email address.');
  }

  return { ok: errors.length === 0, errors };
}

/** Convenience for call sites that only need the first problem to report. */
export function firstPasswordError(
  password: string,
  context: PasswordCheckContext = {},
): string | null {
  const result = checkAdminPassword(password, context);
  return result.ok ? null : result.errors[0]!;
}
