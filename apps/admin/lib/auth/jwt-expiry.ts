/** Decode JWT `exp` without verification — warn timer only, never for auth decisions. */

export function getJwtExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const payload = parts[1]!;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const json =
      typeof atob === 'function'
        ? atob(normalized + pad)
        : Buffer.from(normalized + pad, 'base64').toString('utf8');
    const parsed = JSON.parse(json) as { exp?: unknown };
    if (typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp)) return null;
    return parsed.exp * 1000;
  } catch {
    return null;
  }
}

/** Ms until Stage 1 soft warn (default 60s before exp). */
export const SESSION_WARN_BEFORE_MS = 60_000;

export function msUntilSessionWarn(token: string | null | undefined, now = Date.now()): number | null {
  const expMs = getJwtExpiryMs(token);
  if (expMs == null) return null;
  return expMs - SESSION_WARN_BEFORE_MS - now;
}

export function isJwtExpired(token: string | null | undefined, now = Date.now(), skewMs = 5_000): boolean {
  const expMs = getJwtExpiryMs(token);
  if (expMs == null) return false;
  return now >= expMs - skewMs;
}
