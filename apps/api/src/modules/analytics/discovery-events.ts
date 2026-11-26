/**
 * First-party discovery events (Nov 2026): what the storefront sends to tell
 * whether search and the product lists help people buy.
 *
 * They come through a PUBLIC endpoint, so what is stored is decided here, not
 * by the sender: an allow-list of properties, each in the one shape it may
 * take. Ids, positions and counts only. Words a shopper typed, URLs, phone
 * numbers and order numbers have no shape that passes, so they cannot be
 * stored even if a client (ours with a bug, or anyone else's) sends them.
 *
 * Keep in step with `apps/web/lib/analytics/first-party.ts`.
 */
export const DISCOVERY_EVENTS: ReadonlySet<string> = new Set([
  'session.started',
  'list.impression',
  'list.click',
  'nav.back_restore',
  'search.viewed',
  'search.recovery_click',
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A catalogue slug or rail name: lower-case words joined by dashes, with at least one letter. */
const SLUG = /^(?=[a-z0-9_-]*[a-z])[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
const SURFACES = new Set(['plp', 'search', 'home_feed', 'home_rail', 'pdp', 'cart', 'checkout']);
const KINDS = new Set([
  'did_you_mean', 'category', 'shop_by_age', 'shop_by_budget', 'trending', 'gift_finder', 'assistant', 'related',
  'tile', 'retry', 'back_to_top',
]);
const MAX_IDS = 48;

const TEXT_RULES: Record<string, (v: string) => boolean> = {
  surface: (v) => SURFACES.has(v),
  kind: (v) => KINDS.has(v),
  listId: (v) => v.length <= 64 && SLUG.test(v),
  productId: (v) => UUID.test(v),
  searchId: (v) => UUID.test(v),
};
const NUMBER_KEYS = new Set(['position', 'page', 'count', 'total']);

export function sanitizeDiscoveryProperties(input: unknown): Record<string, string | number | string[]> {
  const out: Record<string, string | number | string[]> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (typeof value === 'number') {
      if (NUMBER_KEYS.has(key) && Number.isFinite(value) && value >= 0 && value <= 100_000) out[key] = Math.trunc(value);
    } else if (typeof value === 'string') {
      if (TEXT_RULES[key]?.(value)) out[key] = value;
    } else if (Array.isArray(value) && key === 'productIds') {
      const ids = value.filter((v): v is string => typeof v === 'string' && UUID.test(v)).slice(0, MAX_IDS);
      if (ids.length) out[key] = ids;
    }
  }
  return out;
}

/** The properties to store for an event: discovery events are reduced to the allow-list, others pass as they are. */
export function storedProperties(eventName: string, properties: Record<string, unknown> | undefined) {
  return DISCOVERY_EVENTS.has(eventName) ? sanitizeDiscoveryProperties(properties) : properties;
}
