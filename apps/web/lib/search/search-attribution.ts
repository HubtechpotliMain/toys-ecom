import { searchApi } from '@/lib/api';

/**
 * Which search led to a product, so a later add-to-cart or purchase can be
 * credited to that query ("search conversion"). Kept in sessionStorage — this
 * tab, this visit — for 30 minutes, keyed by product slug: no account, no
 * contact details, nothing that outlives the session.
 */
const KEY = 'kj_search_attribution';
const TTL_MS = 30 * 60_000;
const MAX_ENTRIES = 50;

type Entry = { q: string; at: number; id?: string; carted?: boolean };

function read(): Record<string, Entry> {
  try {
    const raw = sessionStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, Entry>) : {};
    const now = Date.now();
    return Object.fromEntries(Object.entries(parsed).filter(([, e]) => e && now - e.at < TTL_MS));
  } catch {
    return {};
  }
}

function write(map: Record<string, Entry>) {
  try {
    const entries = Object.entries(map).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_ENTRIES);
    sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* storage blocked (private mode): attribution is best-effort */
  }
}

/** A shopper opened a product from search results or suggestions for `query`. */
export function rememberSearchClick(product: { id: string; slug: string }, query: string) {
  const q = query.trim();
  if (!product.slug || !q) return;
  const map = read();
  map[product.slug] = { q, at: Date.now(), id: product.id };
  write(map);
}

/**
 * Report a search-attributed add-to-cart or purchase for products (by slug —
 * the identifier order lines carry) that were opened from search.
 */
export function reportSearchConversion(type: 'add_to_cart' | 'purchase', slugs: string[]) {
  const map = read();
  let changed = false;
  for (const slug of new Set(slugs)) {
    const entry = map[slug];
    if (!entry) continue;
    // One add-to-cart per attributed product (quantity changes are not new intent).
    if (type === 'add_to_cart') {
      if (entry.carted) continue;
      entry.carted = true;
      changed = true;
    }
    void searchApi.event({ type, query: entry.q, productId: entry.id, surface: 'results' });
    if (type === 'purchase') {
      delete map[slug];
      changed = true;
    }
  }
  if (changed) write(map);
}
