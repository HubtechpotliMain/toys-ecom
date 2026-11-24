import type { ApiResponse, CardView } from '@repo/types';
import { apiFetch, ApiClientError } from './api-client';

export type RecommendationResult = { block: string; products: CardView[]; source?: string };
type Single = (
  strategy: string,
  params: { productId?: string; limit?: number },
  token?: string | null,
  guestId?: string | null,
) => Promise<ApiResponse<RecommendationResult>>;

interface Pending {
  strategy: string;
  limit: number;
  resolve: (v: ApiResponse<RecommendationResult>) => void;
  reject: (e: unknown) => void;
}
interface Group {
  productId?: string;
  token?: string | null;
  guestId?: string | null;
  items: Pending[];
}

/** Long enough to catch rails that mount in the same commit or the next frame. */
const WINDOW_MS = 12;
const MAX_ITEMS = 8;

/**
 * Combines recommendation requests made at the same moment into one
 * `GET /cx/recommendations/batch` call.
 *
 * A product page mounted five rails that each fetched their own strategy, so
 * every PDP view fired five recommendation requests in the same millisecond
 * (plus reviews, questions, cart, wishlist): seven API calls in parallel,
 * measured live on 24 Nov 2026. Now they share one request.
 *
 * Safe by construction:
 * - Only requests with the same product, token and guest id are combined.
 * - A lone request goes out as the ordinary single call.
 * - If the batch endpoint is missing (API older than the storefront: they
 *   deploy separately) or fails, every request falls back to its own single
 *   call, and after a 404/400/405 batching is switched off for the session.
 * - A strategy the batch could not answer is retried on its own.
 */
export function createRecommendationBatcher(single: Single, fetchBatch = defaultFetchBatch) {
  const groups = new Map<string, Group>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let unsupported = false;

  const sendSingle = (g: Group, p: Pending) =>
    single(p.strategy, { productId: g.productId, limit: p.limit }, g.token, g.guestId).then(p.resolve, p.reject);

  async function flushGroup(g: Group) {
    // Same strategy+limit asked twice in one window: answer both from one item.
    const byKey = new Map<string, Pending[]>();
    for (const p of g.items) {
      const key = `${p.strategy}:${p.limit}`;
      byKey.set(key, [...(byKey.get(key) ?? []), p]);
    }
    const keys = [...byKey.keys()];
    if (unsupported || keys.length < 2) {
      for (const p of g.items) void sendSingle(g, p);
      return;
    }
    for (let i = 0; i < keys.length; i += MAX_ITEMS) {
      const chunk = keys.slice(i, i + MAX_ITEMS);
      let results: Record<string, RecommendationResult | { error: true }> | null = null;
      try {
        results = await fetchBatch(chunk, g.productId, g.token, g.guestId);
      } catch (err) {
        if (err instanceof ApiClientError && [400, 404, 405].includes(err.status)) unsupported = true;
      }
      for (const key of chunk) {
        const answer = results?.[key];
        for (const p of byKey.get(key)!) {
          if (answer && !('error' in answer)) p.resolve({ success: true, data: answer, error: null } as ApiResponse<RecommendationResult>);
          else void sendSingle(g, p);
        }
      }
    }
  }

  function flush() {
    timer = null;
    const all = [...groups.values()];
    groups.clear();
    for (const g of all) void flushGroup(g);
  }

  return function batchedRecommendations(
    strategy: string,
    params: { productId?: string; limit?: number },
    token?: string | null,
    guestId?: string | null,
  ): Promise<ApiResponse<RecommendationResult>> {
    if (typeof window === 'undefined') return single(strategy, params, token, guestId);
    const limit = params.limit ?? 8;
    const groupKey = `${params.productId ?? ''}|${token ?? ''}|${guestId ?? ''}`;
    return new Promise((resolve, reject) => {
      const g = groups.get(groupKey) ?? { productId: params.productId, token, guestId, items: [] };
      g.items.push({ strategy, limit, resolve, reject });
      groups.set(groupKey, g);
      timer ??= setTimeout(flush, WINDOW_MS);
    });
  };
}

async function defaultFetchBatch(
  keys: string[],
  productId: string | undefined,
  token?: string | null,
  guestId?: string | null,
) {
  const res = await apiFetch<{ results: Record<string, RecommendationResult | { error: true }> }>(
    '/cx/recommendations/batch',
    { params: { items: keys.join(','), productId }, token: token ?? undefined, guestId: guestId ?? undefined },
  );
  return res.data?.results ?? null;
}
