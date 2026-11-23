/**
 * Returns `target` only when it is a same-site relative path, else `fallback`.
 *
 * Used for the `?redirect=` parameter on /login and /register. Before
 * 23 Nov 2026 the middleware passed that value straight to
 * `new URL(value, request.url)`, so `/login?redirect=https://evil.example`
 * sent a signed-in shopper to any site (an open redirect, useful for
 * phishing). Browsers also treat `\` as `/`, so `/\evil.example` is a
 * protocol-relative URL and must be refused as well as `//evil.example`.
 */
export function safeRedirectPath(target: string | null | undefined, fallback = '/account'): string {
  if (!target) return fallback;
  // Control characters (tab, newline) are stripped by URL parsers and can hide `//`.
  if (/[\u0000-\u001f\u007f]/.test(target)) return fallback;
  if (!target.startsWith('/')) return fallback;
  if (target.startsWith('//') || target.startsWith('/\\')) return fallback;
  try {
    const base = 'https://same-origin.invalid';
    const resolved = new URL(target, base);
    if (resolved.origin !== base) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}
