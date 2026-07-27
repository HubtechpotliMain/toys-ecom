/** Vercel production + preview deployments (admin/web), including team/project suffixes. */
const VERCEL_APP = /^https:\/\/([a-z0-9-]+\.)*vercel\.app$/i;

/** Khilona Junction storefront + admin custom domains. */
const KHJ_DOMAIN = /^https:\/\/([a-z0-9-]+\.)?khilonajunction\.com$/i;

const LOCALHOST = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function isAllowedCorsOrigin(origin: string, allowlist: string[]): boolean {
  if (allowlist.includes(origin)) return true;
  if (VERCEL_APP.test(origin)) return true;
  if (KHJ_DOMAIN.test(origin)) return true;
  if (LOCALHOST.test(origin)) return true;
  return false;
}
