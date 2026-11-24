/**
 * `GET /cx/recommendations/batch?items=related:8,same_brand:8&productId=…`
 *
 * A product page asked for five recommendation strategies as five separate
 * requests fired in the same instant (measured live 24 Nov 2026: 7 parallel
 * API calls on every PDP view, each its own proxy hop, throttle check and
 * guest resolution). The batch endpoint answers them in one request; the
 * storefront combines calls made in the same tick.
 */
export const MAX_BATCH_ITEMS = 8;
const MAX_LIMIT = 24;

export interface BatchItem {
  /** Key the client looks its answer up by: exactly the `strategy:limit` it sent. */
  key: string;
  strategy: string;
  limit: number;
}

const STRATEGY = /^[a-z][a-z_]{1,39}$/;

/**
 * Parse `items`. Malformed strategy names are dropped; any well-formed name is
 * accepted, as on the single endpoint (unknown ones map to a fallback block),
 * duplicates collapse, limits are clamped to 1..24 (default 8), and at most
 * eight items are accepted.
 */
export function parseBatchItems(raw: string | undefined): BatchItem[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const out: BatchItem[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const [strategyRaw, limitRaw] = part.trim().split(':');
    const strategy = (strategyRaw ?? '').trim();
    if (!STRATEGY.test(strategy)) continue;
    const n = Number(limitRaw);
    const limit = Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), MAX_LIMIT) : 8;
    const key = `${strategy}:${limit}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ key, strategy, limit });
    if (out.length >= MAX_BATCH_ITEMS) break;
  }
  return out;
}

/**
 * Run each item; one failing strategy does not fail the others. A failed item
 * is reported as `{ error: true }` so the client can retry it on its own.
 */
export async function runBatch<T>(
  items: BatchItem[],
  run: (item: BatchItem) => Promise<T>,
): Promise<Record<string, T | { error: true }>> {
  const settled = await Promise.allSettled(items.map((item) => run(item)));
  const results: Record<string, T | { error: true }> = {};
  settled.forEach((s, i) => {
    results[items[i]!.key] = s.status === 'fulfilled' ? s.value : { error: true };
  });
  return results;
}
