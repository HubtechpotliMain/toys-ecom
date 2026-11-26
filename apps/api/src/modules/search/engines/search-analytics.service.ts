import { Injectable, Logger } from '@nestjs/common';
import { SearchRepository } from '../search.repository';
import { AnalyticsEventPublisher } from '../../analytics/events/analytics-event.publisher';
import { foldDevanagariDigits } from '../text/devanagari';
import { isJunkQuery, normalizeQuery } from '../text/search-normalize';

/** Search funnel events the storefront reports (POST /search/events). */
export const SEARCH_EVENT_TYPES = [
  'click',
  'suggestion_selected',
  'correction_accepted',
  'add_to_cart',
  'purchase',
] as const;
export type SearchEventType = (typeof SEARCH_EVENT_TYPES)[number];

const EVENT_NAME: Record<SearchEventType, string> = {
  click: 'search.clicked',
  suggestion_selected: 'search.suggestion_selected',
  correction_accepted: 'search.correction_accepted',
  add_to_cart: 'search.add_to_cart',
  purchase: 'search.purchase',
};

export interface SearchEvent {
  type: SearchEventType;
  query: string;
  productId?: string;
  /** 1-based rank of the clicked item in the list it was shown in. */
  position?: number;
  /** autocomplete | results */
  surface?: string;
  /** suggestion kind for suggestion_selected: product | query | category | brand */
  suggestionType?: string;
  userId?: string;
  sessionId?: string;
}

/**
 * Privacy: queries are stored without user identifiers in the daily
 * aggregate; raw logs carry the user id only when signed in (needed for
 * per-account search history the platform already exposes) and never
 * contact details. Queries that look like an order number, phone or email
 * — shoppers do paste those into the search box — are not stored at all.
 */
export function isSensitiveQuery(query: string): boolean {
  if (/\S+@\S+\.\S+/.test(query)) return true; // email
  if (/\bORD-\d{6,}/i.test(query)) return true; // order number
  // Indian mobile numbers, however they are typed: "98765 43210",
  // "98765-43210", "+91-98765-43210", "9876543210 order", or in Hindi digits.
  // Look at each run of digits and the separators people put inside a phone
  // number, and judge the digits alone.
  const ascii = foldDevanagariDigits(query);
  for (const run of ascii.match(/\+?\d[\d\s().-]{8,}\d/g) ?? []) {
    const digits = run.replace(/\D/g, '');
    if (/^(?:0|91|0091)?[6-9]\d{9}$/.test(digits)) return true;
  }
  return false;
}

@Injectable()
export class SearchAnalyticsService {
  private readonly logger = new Logger(SearchAnalyticsService.name);

  constructor(
    private readonly repo: SearchRepository,
    private readonly analyticsEvents: AnalyticsEventPublisher,
  ) {}

  async trackSearch(opts: {
    /** Row id for `search_logs`, also returned to the client as `searchId` so later events can refer to this search without repeating its words. */
    id?: string;
    query: string;
    resultCount: number;
    latencyMs?: number;
    filters?: Record<string, unknown>;
    userId?: string;
    /** The visitor's anonymous guest id (never a contact detail). */
    guestId?: string;
    sessionId?: string;
    source?: string;
  }) {
    const normalized = normalizeQuery(opts.query);
    // Checked on the text as given too: normalising removes the "@" that marks an email.
    if (isJunkQuery(opts.query) || isJunkQuery(normalized) || isSensitiveQuery(opts.query) || isSensitiveQuery(normalized)) return;
    // `search_logs.session_id` is the only visitor column the table has: it
    // holds the browser session when one is sent, otherwise the guest id.
    const visitor = (opts.sessionId ?? opts.guestId ?? null)?.slice(0, 100) ?? null;

    await Promise.all([
      this.repo.logDailySearch(normalized, opts.resultCount),
      this.repo.insertLog({
        ...(opts.id ? { id: opts.id } : {}),
        query: normalized.slice(0, 255),
        resultCount: opts.resultCount,
        latencyMs: opts.latencyMs ?? null,
        filters: opts.filters ?? {},
        userId: opts.userId ?? null,
        sessionId: visitor,
        source: (opts.source ?? 'web').slice(0, 30),
      }),
    ]);

    this.analyticsEvents.emit({
      eventName: 'search.performed',
      userId: opts.userId,
      sessionId: opts.sessionId,
      anonymousId: opts.guestId,
      sourceModule: 'search',
      properties: {
        ...(opts.id ? { searchId: opts.id } : {}),
        query: normalized.slice(0, 255),
        resultCount: opts.resultCount,
        latencyMs: opts.latencyMs,
        filters: opts.filters ?? {},
      },
    });
  }

  trackClick(query: string, opts?: { userId?: string; sessionId?: string; productId?: string; position?: number }) {
    return this.trackEvent({ type: 'click', query, ...opts });
  }

  /** Never throws — analytics must not fail the request that reports it. */
  async trackEvent(event: SearchEvent) {
    const query = normalizeQuery(event.query).toLowerCase();
    if (isJunkQuery(event.query) || isJunkQuery(query) || isSensitiveQuery(event.query) || isSensitiveQuery(query)) return { tracked: false };
    try {
      this.analyticsEvents.emit({
        eventName: EVENT_NAME[event.type],
        userId: event.userId,
        sessionId: event.sessionId,
        sourceModule: 'search',
        properties: {
          query: query.slice(0, 255),
          ...(event.productId ? { productId: event.productId } : {}),
          ...(event.position ? { position: event.position } : {}),
          ...(event.surface ? { surface: event.surface } : {}),
          ...(event.suggestionType ? { suggestionType: event.suggestionType } : {}),
        },
      });
      if (event.type === 'click') await this.repo.logClick(query);
      return { tracked: true };
    } catch (err) {
      this.logger.warn(`Search event not recorded: ${err instanceof Error ? err.message : String(err)}`);
      return { tracked: false };
    }
  }

  /**
   * Admin search report from real event data only. Rates are null — not 0 —
   * when there is nothing to divide by, so an empty dashboard never reads as
   * "0% conversion".
   */
  async getDashboard(days = 30) {
    const window = Math.min(Math.max(Math.trunc(days) || 30, 1), 365);
    const [totalsRows, topSearches, zeroResults, latency, funnel, recentLogs, quality] = await Promise.all([
      this.repo.getSearchTotals(window),
      this.repo.getTopSearches(window, 25),
      this.repo.getZeroResultSearches(25),
      this.repo.getLatencyStats(Math.min(window, 30)).catch(() => []),
      this.repo.getFunnelByQuery(window, 50).catch(() => ({ rows: [] }) as never),
      this.repo.listRecentLogs(10),
      // Never the reason the report fails to load: unknown reads as "—".
      this.repo.getSearchQuality(window).catch(() => null),
    ]);
    const totals = totalsRows[0] ?? { searches: 0, clicks: 0, zeroResults: 0, uniqueQueries: 0 };
    const funnelRows = normalizeRows<{ query: string; clicks: number; add_to_cart: number; purchases: number }>(funnel);
    const addToCart = funnelRows.reduce((a, r) => a + Number(r.add_to_cart ?? 0), 0);
    const purchases = funnelRows.reduce((a, r) => a + Number(r.purchases ?? 0), 0);
    const rate = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);
    const q = normalizeRows<{ viewed: number; with_results: number; clicked_top_five: number; reformulated: number }>(quality)[0];
    const viewed = Number(q?.viewed ?? 0);
    const withResults = Number(q?.with_results ?? 0);

    return {
      windowDays: window,
      summary: {
        totalSearches: totals.searches,
        uniqueQueries: totals.uniqueQueries,
        zeroResultRate: rate(totals.zeroResults, totals.searches),
        clickThroughRate: rate(totals.clicks, totals.searches),
        addToCartRate: rate(addToCart, totals.searches),
        purchaseRate: rate(purchases, totals.searches),
        // Counted over searches the shopper's browser reported seeing (see
        // SearchRepository.getSearchQuality), so the sample size is shown too.
        trackedSearches: viewed,
        topFiveClickRate: rate(Number(q?.clicked_top_five ?? 0), withResults),
        reformulationRate: rate(Number(q?.reformulated ?? 0), viewed),
      },
      topSearches: topSearches.map((r) => ({
        query: r.query,
        searches: Number(r.searches),
        clicks: Number(r.clicks),
        zeroResults: Number(r.zeroResults),
        ctr: rate(Number(r.clicks), Number(r.searches)),
      })),
      zeroResultSearches: zeroResults
        .filter((r) => !isJunkQuery(r.query))
        .map((r) => ({ query: r.query, zeroResults: Number(r.zeroResults) })),
      // Queries shoppers click through on but that never convert: relevance
      // or merchandising problems worth a look.
      clickedNotPurchased: funnelRows
        .filter((r) => Number(r.clicks) >= 3 && Number(r.purchases) === 0)
        .slice(0, 15)
        .map((r) => ({ query: r.query, clicks: Number(r.clicks), addToCart: Number(r.add_to_cart) })),
      latency: latency.map((l) => ({
        source: l.source,
        searches: Number(l.searches),
        p50: l.p50 == null ? null : Math.round(Number(l.p50)),
        p95: l.p95 == null ? null : Math.round(Number(l.p95)),
      })),
      recentLogs,
      trending: [] as string[],
    };
  }
}

/** drizzle's execute() returns rows directly on some drivers and `{ rows }` on others. */
function normalizeRows<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  const rows = (res as { rows?: T[] } | null)?.rows;
  return Array.isArray(rows) ? rows : [];
}
