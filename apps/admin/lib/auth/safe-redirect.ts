/** Allow only same-origin relative paths for post-login redirect. */
export function sanitizeAdminRedirect(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//')) return fallback;
  if (trimmed.includes('://')) return fallback;
  if (trimmed.toLowerCase().startsWith('/login')) return fallback;
  return trimmed;
}

export function currentAdminReturnPath(): string {
  if (typeof window === 'undefined') return '/dashboard';
  const path = `${window.location.pathname}${window.location.search}`;
  return sanitizeAdminRedirect(path);
}
