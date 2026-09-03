/**
 * Structural redaction for audit payloads.
 *
 * The rule "never log secrets" cannot be a code-review convention — one
 * careless `newValues: dto` at any call site leaks a password into a table
 * that, by design, can never be edited or deleted. So redaction happens inside
 * `AuditService.log()`, below every caller, and is enforced by tests.
 *
 * Matching is on the KEY, case-insensitively, as a substring. That is
 * deliberately aggressive: a false positive costs a redacted diff, a false
 * negative costs a permanently recorded credential.
 */

const SENSITIVE_KEY_PATTERNS = [
  'password',
  'passwd',
  'secret',
  'token',
  'apikey',
  'api_key',
  'authorization',
  'auth',
  'credential',
  'privatekey',
  'private_key',
  'otp',
  'totp',
  'mfa',
  'twofactor',
  'two_factor',
  'recoverycode',
  'recovery_code',
  'backupcode',
  'backup_code',
  'cvv',
  'cardnumber',
  'card_number',
  'pan',
  'pin',
  'salt',
  'hash',
  'signature',
  'cookie',
  'session',
  'webhooksecret',
  'webhook_secret',
];

export const REDACTED = '[redacted]';

/** Keys that contain the substring but are safe and useful to keep. */
const ALLOWLIST = new Set([
  'sessionid',
  'session_id',
  'sessioncount',
  'session_count',
  'authmethod',
  'auth_method',
  'twofactorstatus',
  'two_factor_status',
  'recoverycodesremaining',
  'recovery_codes_remaining',
]);

export function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (ALLOWLIST.has(normalized)) return false;
  const collapsed = normalized.replace(/_/g, '');
  if (ALLOWLIST.has(collapsed)) return false;
  return SENSITIVE_KEY_PATTERNS.some((pattern) => collapsed.includes(pattern.replace(/_/g, '')));
}

/** Depth cap: audit rows are evidence, not a place to serialise object graphs. */
const MAX_DEPTH = 6;
const MAX_STRING_LENGTH = 2000;
const MAX_ARRAY_LENGTH = 100;

export function redactAuditValue(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (depth >= MAX_DEPTH) return '[truncated]';

  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}…[truncated]`
      : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();

  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ARRAY_LENGTH).map((v) => redactAuditValue(v, depth + 1));
    if (value.length > MAX_ARRAY_LENGTH) items.push(`…${value.length - MAX_ARRAY_LENGTH} more`);
    return items;
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = isSensitiveKey(key) ? REDACTED : redactAuditValue(val, depth + 1);
    }
    return out;
  }

  // Functions, symbols, bigints — never meaningful in an audit diff.
  return undefined;
}

/**
 * Reduce a before/after pair to only the fields that actually changed, so the
 * record answers "what did they change" rather than dumping whole rows.
 */
export function diffAuditValues(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): { oldValues: Record<string, unknown> | null; newValues: Record<string, unknown> | null } {
  if (!before || !after) {
    return {
      oldValues: (redactAuditValue(before ?? null) as Record<string, unknown> | null) ?? null,
      newValues: (redactAuditValue(after ?? null) as Record<string, unknown> | null) ?? null,
    };
  }

  const oldValues: Record<string, unknown> = {};
  const newValues: Record<string, unknown> = {};

  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    oldValues[key] = isSensitiveKey(key) ? REDACTED : redactAuditValue(a);
    newValues[key] = isSensitiveKey(key) ? REDACTED : redactAuditValue(b);
  }

  return {
    oldValues: Object.keys(oldValues).length ? oldValues : null,
    newValues: Object.keys(newValues).length ? newValues : null,
  };
}
