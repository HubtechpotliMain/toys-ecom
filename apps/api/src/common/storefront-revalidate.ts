import { resolveStorefrontUrl } from './storefront-url';

/**
 * Asks the storefront (apps/web `POST /api/revalidate`) to drop every Next.js
 * cache entry carrying the given tags.
 *
 * Next's fetch cache only replaces an entry when the refetch returns HTTP 200
 * (next/dist/server/lib/patch-fetch.js: `res.status === 200`). When a
 * slug stops existing (a category renamed or deleted, by an admin or by a
 * migration) the API answers 404, so the storefront keeps serving the old 200
 * on every dynamic render until the tag is revalidated. Live example:
 * `/categories/barbie-dolls?…` still rendered the pre-rename page hours after
 * migration 0095 renamed it.
 *
 * Never throws: a failed revalidation must not fail the write that caused it.
 */
export async function revalidateStorefrontTags(
  tags: string[],
  warn: (message: string) => void = (m) => console.warn(m),
): Promise<{ skipped: true } | { results: Array<{ tag: string; ok: boolean }> }> {
  // WEB_APP_URL is the storefront URL the API's config schema actually defines
  // (env.schema.ts, also used for email links). Reading only WEB_URL /
  // STOREFRONT_URL meant production posted every revalidation to
  // localhost:3000 and silently failed, CMS changes included.
  // In production a service with none of these set now targets the canonical
  // site instead of localhost (see storefront-url.ts).
  const webUrl = resolveStorefrontUrl() ?? 'http://localhost:3000';
  const secret = process.env.REVALIDATE_SECRET ?? process.env.JWT_ACCESS_SECRET ?? '';
  if (!secret) return { skipped: true };

  const results: Array<{ tag: string; ok: boolean }> = [];
  for (const tag of tags) {
    try {
      // Sent as a header, not a query param — the secret otherwise ends up
      // verbatim in access logs / CDN logs / error-monitoring breadcrumbs.
      const url = `${webUrl.replace(/\/$/, '')}/api/revalidate?tag=${encodeURIComponent(tag)}`;
      const res = await fetch(url, { method: 'POST', headers: { 'x-revalidate-secret': secret } });
      results.push({ tag, ok: res.ok });
      if (!res.ok) warn(`Revalidate ${tag} → ${res.status}`);
    } catch (err) {
      warn(`Revalidate ${tag} failed: ${err}`);
      results.push({ tag, ok: false });
    }
  }
  return { results };
}

/**
 * Tags on every storefront fetch of catalogue taxonomy: list endpoints carry
 * `taxonomy`; detail endpoints carry `category`, `brand` or `collection` next
 * to their per-slug tag, so these four reach every entry, old slugs included.
 */
export const STOREFRONT_TAXONOMY_TAGS = ['taxonomy', 'category', 'brand', 'collection'];
