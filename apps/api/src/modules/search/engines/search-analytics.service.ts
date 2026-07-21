import { Injectable } from '@nestjs/common';
import { SearchRepository } from '../search.repository';
import { AnalyticsEventPublisher } from '../../analytics/events/analytics-event.publisher';

@Injectable()
export class SearchAnalyticsService {
  constructor(
    private readonly repo: SearchRepository,
    private readonly analyticsEvents: AnalyticsEventPublisher,
  ) {}

  async trackSearch(opts: {
    query: string;
    resultCount: number;
    latencyMs?: number;
    filters?: Record<string, unknown>;
    userId?: string;
    sessionId?: string;
    source?: string;
  }) {
    const normalized = opts.query.trim();
    if (!normalized) return;

    await Promise.all([
      this.repo.logDailySearch(normalized, opts.resultCount),
      this.repo.insertLog({
        query: normalized.slice(0, 255),
        resultCount: opts.resultCount,
        latencyMs: opts.latencyMs ?? null,
        filters: opts.filters ?? {},
        userId: opts.userId ?? null,
        sessionId: opts.sessionId ?? null,
        source: opts.source ?? 'web',
      }),
    ]);

    this.analyticsEvents.emit({
      eventName: 'search.performed',
      userId: opts.userId,
      sessionId: opts.sessionId,
      sourceModule: 'search',
      properties: {
        query: normalized.slice(0, 255),
        resultCount: opts.resultCount,
        latencyMs: opts.latencyMs,
        filters: opts.filters ?? {},
      },
    });
  }

  trackClick(query: string, opts?: { userId?: string; sessionId?: string; productId?: string }) {
    const normalized = query.trim();
    if (normalized) {
      this.analyticsEvents.emit({
        eventName: 'search.clicked',
        userId: opts?.userId,
        sessionId: opts?.sessionId,
        sourceModule: 'search',
        properties: {
          query: normalized.slice(0, 255),
          productId: opts?.productId,
        },
      });
    }
    return this.repo.logClick(query);
  }

  getTrending(limit = 10) {
    return this.repo.getTrendingQueries(limit);
  }

  async getDashboard() {
    const [topSearches, zeroResults, recentLogs, trending] = await Promise.all([
      this.repo.getTopSearches(30, 20),
      this.repo.getZeroResultSearches(15),
      this.repo.listRecentLogs(10),
      this.repo.getTrendingQueries(10),
    ]);

    const totalSearches = topSearches.reduce((a, r) => a + Number(r.searches ?? 0), 0);
    const totalZero = zeroResults.reduce((a, r) => a + Number(r.zeroResults ?? 0), 0);

    return {
      topSearches,
      zeroResultSearches: zeroResults,
      recentLogs,
      trending: trending.map((t) => t.query),
      summary: {
        totalSearches,
        zeroResultRate: totalSearches > 0 ? Math.round((totalZero / totalSearches) * 100) : 0,
        uniqueQueries: topSearches.length,
      },
    };
  }
}
