import { permanentRedirect, redirect } from 'next/navigation';
import { seoApi } from '@/lib/api';

/**
 * Last-chance resolution for a catalogue URL that the API reports as missing.
 *
 * Products, categories and brands get renamed; the API records every rename
 * in `slug_history` and mints a row in `redirects` (see SlugManagerService),
 * and admins can add manual redirects too. Until now nothing on the
 * storefront ever consulted those tables, so a renamed product simply 404'd
 * for search engines and for every existing backlink.
 *
 * Called only from the 404 branch of a dynamic route — never on the hot path
 * — so the extra request is paid once per dead URL and cached for an hour.
 *
 * Only same-site paths are followed: a redirect row pointing at another host
 * is ignored rather than turning the storefront into an open redirector.
 */
export async function followLegacyRedirect(fromPath: string): Promise<never | void> {
  let target: { toPath: string; statusCode: number; isActive?: boolean } | null = null;
  try {
    const res = await seoApi.resolveRedirect(fromPath);
    target = res.data ?? null;
  } catch {
    return;
  }
  if (!target || target.isActive === false) return;
  const to = target.toPath?.trim();
  if (!to || !to.startsWith('/') || to.startsWith('//') || to === fromPath) return;
  if (target.statusCode === 302 || target.statusCode === 307) redirect(to);
  permanentRedirect(to);
}
