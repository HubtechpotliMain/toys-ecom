/**
 * Vercel preview deployments, scoped to this project's own deployments.
 *
 * The previous pattern was `^https://([a-z0-9-]+\.)*vercel\.app$`, which trusts
 * *every* Vercel deployment on the internet as a credentialed origin — anyone
 * could deploy a page to vercel.app and be allowed. Preview URLs Vercel
 * generates take the form `<project>-<hash>-<team>.vercel.app`, so requiring a
 * known project or team slug narrows this to deployments we actually own.
 *
 * Configure with CORS_VERCEL_SCOPE (comma-separated slugs). With nothing
 * configured, no vercel.app origin is trusted — production runs on the custom
 * domains below, so that is the safe default rather than a functional loss.
 */
function buildVercelPattern(scopes: string[]): RegExp | null {
  if (!scopes.length) return null;
  const alternation = scopes
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  if (!alternation) return null;
  // Matches <anything>-<scope>.vercel.app and <scope>.vercel.app
  return new RegExp(`^https://([a-z0-9-]+-)?(${alternation})(-[a-z0-9-]+)?\\.vercel\\.app$`, 'i');
}

/** Khilona Junction storefront + admin custom domains. */
const KHJ_DOMAIN = /^https:\/\/([a-z0-9-]+\.)?khilonajunction\.com$/i;

const LOCALHOST = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export interface CorsPolicyOptions {
  /** Vercel team/project slugs whose preview deployments are trusted. */
  vercelScopes?: string[];
  /** Localhost is a legitimate origin in development and a liability in production. */
  allowLocalhost?: boolean;
}

export function isAllowedCorsOrigin(
  origin: string,
  allowlist: string[],
  options: CorsPolicyOptions = {},
): boolean {
  // An explicit allowlist entry always wins — that is the supported way to add
  // a domain without touching this file.
  if (allowlist.includes(origin)) return true;

  const vercelPattern = buildVercelPattern(options.vercelScopes ?? []);
  if (vercelPattern?.test(origin)) return true;

  if (KHJ_DOMAIN.test(origin)) return true;

  // Previously unconditional, so any process bound to a victim's localhost was
  // a trusted credentialed origin in production too.
  if (options.allowLocalhost !== false && LOCALHOST.test(origin)) return true;

  return false;
}
