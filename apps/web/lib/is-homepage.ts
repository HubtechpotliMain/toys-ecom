/**
 * Whether a pathname is the storefront homepage.
 *
 * On the client `usePathname()` returns "/". During server rendering on Vercel
 * the root route is invoked by its internal name, so the same hook returns
 * "/index" — and every `pathname === '/'` gate (header variant, category
 * strip, mobile discovery grid) picked the *inner-page* chrome on the server
 * and the homepage chrome on the client. That mismatch was the React #418
 * hydration error recorded on every live homepage visit: React threw the
 * server HTML away and re-rendered the whole page on the client, which is
 * why the category strip appeared seconds after the rest of the page.
 */
export function isHomePathname(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const p = pathname.replace(/\/+$/, '') || '/';
  return p === '/' || p === '/index';
}
