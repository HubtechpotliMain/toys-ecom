/**
 * Every browser call relayed by /api/proxy reaches the API from the Worker's
 * egress address, so without this the API's per-IP anonymous limit counted all
 * shoppers (and product-page renders) as one 300/min bucket. With
 * STOREFRONT_RENDER_KEY set, the relay names the shopper's address from
 * CF-Connecting-IP — which Cloudflare sets itself and a browser cannot forge —
 * and the API keys the limit on it (AppThrottlerGuard). Headers in that
 * namespace that arrived from the browser are dropped first, whatever the
 * configuration, so a browser can never present the key or pick an address.
 *
 * Server-only: STOREFRONT_RENDER_KEY is not NEXT_PUBLIC.
 */
export function applyShopperIdentity(
  out: Headers,
  incoming: Headers,
  renderKey: string | undefined = process.env.STOREFRONT_RENDER_KEY,
): void {
  const names: string[] = [];
  out.forEach((_value, name) => names.push(name));
  for (const name of names) {
    if (name.toLowerCase().startsWith('x-storefront-')) out.delete(name);
  }
  const shopperIp = incoming.get('cf-connecting-ip')?.trim();
  if (!renderKey || !shopperIp) return;
  out.set('X-Storefront-Render-Key', renderKey);
  out.set('X-Storefront-Client-IP', shopperIp);
}
