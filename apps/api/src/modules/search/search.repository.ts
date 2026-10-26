import { Inject, Injectable } from '@nestjs/common';
import {
  categories,
  createDatabase,
  searchAnalyticsDaily,
  searchIndexJobs,
  searchLogs,
  searchRules,
  searchStopWords,
  searchSynonyms,
  searchSyncQueue,
  subcategories,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

@Injectable()
export class SearchRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  // ─── Synonyms ──────────────────────────────────────────────────────────────

  listSynonyms(activeOnly = true) {
    const q = this.db.select().from(searchSynonyms).orderBy(searchSynonyms.term);
    return activeOnly ? q.where(eq(searchSynonyms.isActive, true)) : q;
  }

  upsertSynonym(d: typeof searchSynonyms.$inferInsert) {
    return this.db
      .insert(searchSynonyms)
      .values(d)
      .onConflictDoUpdate({
        target: searchSynonyms.term,
        set: { ...d, updatedAt: new Date() },
      })
      .returning();
  }

  deleteSynonym(id: string) {
    return this.db.update(searchSynonyms).set({ isActive: false, updatedAt: new Date() }).where(eq(searchSynonyms.id, id));
  }

  /** Names of active categories and subcategories (for plural synonyms). */
  async listTaxonomyNames(): Promise<string[]> {
    const [cats, subs] = await Promise.all([
      this.db.select({ name: categories.name }).from(categories).where(eq(categories.isActive, true)),
      this.db
        .select({ name: subcategories.name })
        .from(subcategories)
        .where(and(eq(subcategories.isActive, true), isNull(subcategories.deletedAt))),
    ]);
    return [...cats, ...subs].map((r) => r.name);
  }

  // ─── Stop Words ──────────────────────────────────────────────────────────────

  listStopWords(activeOnly = true) {
    const q = this.db.select().from(searchStopWords).orderBy(searchStopWords.word);
    return activeOnly ? q.where(eq(searchStopWords.isActive, true)) : q;
  }

  addStopWord(d: typeof searchStopWords.$inferInsert) {
    return this.db.insert(searchStopWords).values(d).onConflictDoNothing().returning();
  }

  deleteStopWord(id: string) {
    return this.db.delete(searchStopWords).where(eq(searchStopWords.id, id));
  }

  // ─── Rules ─────────────────────────────────────────────────────────────────

  listRules(activeOnly = true) {
    const q = this.db.select().from(searchRules).orderBy(searchRules.sortOrder);
    return activeOnly ? q.where(eq(searchRules.isActive, true)) : q;
  }

  upsertRule(d: typeof searchRules.$inferInsert) {
    return this.db.insert(searchRules).values(d).returning();
  }

  updateRule(id: string, d: Partial<typeof searchRules.$inferInsert>) {
    return this.db.update(searchRules).set({ ...d, updatedAt: new Date() }).where(eq(searchRules.id, id)).returning();
  }

  deleteRule(id: string) {
    return this.db.update(searchRules).set({ isActive: false, updatedAt: new Date() }).where(eq(searchRules.id, id));
  }

  // ─── Index Jobs ──────────────────────────────────────────────────────────────

  createIndexJob(d: typeof searchIndexJobs.$inferInsert) {
    return this.db.insert(searchIndexJobs).values(d).returning();
  }

  updateIndexJob(id: string, d: Partial<typeof searchIndexJobs.$inferInsert>) {
    return this.db.update(searchIndexJobs).set(d).where(eq(searchIndexJobs.id, id)).returning();
  }

  listIndexJobs(limit = 20) {
    return this.db.select().from(searchIndexJobs).orderBy(desc(searchIndexJobs.createdAt)).limit(limit);
  }

  getLatestIndexJob(indexName: string) {
    return this.db
      .select()
      .from(searchIndexJobs)
      .where(eq(searchIndexJobs.indexName, indexName))
      .orderBy(desc(searchIndexJobs.createdAt))
      .limit(1);
  }

  // ─── Search Logs ───────────────────────────────────────────────────────────

  insertLog(d: typeof searchLogs.$inferInsert) {
    return this.db.insert(searchLogs).values(d);
  }

  listRecentLogs(limit = 50) {
    return this.db.select().from(searchLogs).orderBy(desc(searchLogs.createdAt)).limit(limit);
  }

  // ─── Analytics (daily aggregates) ──────────────────────────────────────────

  logDailySearch(query: string, total: number) {
    const today = new Date().toISOString().slice(0, 10);
    const normalized = query.trim().toLowerCase().slice(0, 255);
    if (!normalized) return Promise.resolve();
    return this.db
      .insert(searchAnalyticsDaily)
      .values({
        date: today,
        query: normalized,
        searchCount: 1,
        zeroResultCount: total === 0 ? 1 : 0,
      })
      .onConflictDoUpdate({
        target: [searchAnalyticsDaily.date, searchAnalyticsDaily.query],
        set: {
          searchCount: sql`${searchAnalyticsDaily.searchCount} + 1`,
          zeroResultCount: sql`${searchAnalyticsDaily.zeroResultCount} + ${total === 0 ? 1 : 0}`,
          updatedAt: new Date(),
        },
      });
  }

  logClick(query: string) {
    const today = new Date().toISOString().slice(0, 10);
    const normalized = query.trim().toLowerCase().slice(0, 255);
    if (!normalized) return Promise.resolve();
    return this.db
      .insert(searchAnalyticsDaily)
      .values({ date: today, query: normalized, clickCount: 1, searchCount: 0, zeroResultCount: 0 })
      .onConflictDoUpdate({
        target: [searchAnalyticsDaily.date, searchAnalyticsDaily.query],
        set: {
          clickCount: sql`${searchAnalyticsDaily.clickCount} + 1`,
          updatedAt: new Date(),
        },
      });
  }

  /**
   * Queries shoppers ran successfully at least `minSuccessful` times in the
   * window — "successful" meaning the search returned something. Used for
   * trending chips and autocomplete query suggestions.
   *
   * The old version ordered single per-day rows by that day's count, so it
   * returned the same query once per day and happily surfaced "R", "Dro" and
   * "{search_term_string}" — keystroke and crawler noise — as "trending".
   */
  getTrendingQueries(limit = 10, days = 30, minSuccessful = 3) {
    const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const successful = sql<number>`sum(${searchAnalyticsDaily.searchCount} - ${searchAnalyticsDaily.zeroResultCount})`;
    return this.db
      .select({ query: searchAnalyticsDaily.query, count: successful.as('count') })
      .from(searchAnalyticsDaily)
      .where(
        and(
          sql`${searchAnalyticsDaily.date} >= ${since}`,
          sql`char_length(${searchAnalyticsDaily.query}) between 3 and 60`,
          sql`${searchAnalyticsDaily.query} !~ '[{}<>]'`,
        ),
      )
      .groupBy(searchAnalyticsDaily.query)
      .having(sql`${successful} >= ${minSuccessful}`)
      .orderBy(sql`${successful} desc`)
      .limit(limit);
  }

  /** Daily totals for the admin search report. */
  getSearchTotals(days = 30) {
    const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    return this.db
      .select({
        searches: sql<number>`coalesce(sum(${searchAnalyticsDaily.searchCount}), 0)::int`,
        clicks: sql<number>`coalesce(sum(${searchAnalyticsDaily.clickCount}), 0)::int`,
        zeroResults: sql<number>`coalesce(sum(${searchAnalyticsDaily.zeroResultCount}), 0)::int`,
        uniqueQueries: sql<number>`count(distinct ${searchAnalyticsDaily.query})::int`,
      })
      .from(searchAnalyticsDaily)
      .where(sql`${searchAnalyticsDaily.date} >= ${since}`);
  }

  /** p50/p95 latency and volume by source over the window, from raw logs. */
  getLatencyStats(days = 7) {
    const since = new Date(Date.now() - days * 86_400_000);
    return this.db
      .select({
        source: searchLogs.source,
        searches: sql<number>`count(*)::int`,
        p50: sql<number>`percentile_cont(0.5) within group (order by ${searchLogs.latencyMs})`,
        p95: sql<number>`percentile_cont(0.95) within group (order by ${searchLogs.latencyMs})`,
      })
      .from(searchLogs)
      .where(sql`${searchLogs.createdAt} >= ${since} and ${searchLogs.latencyMs} is not null`)
      .groupBy(searchLogs.source);
  }

  /** Search-attributed funnel events (search.clicked / search.add_to_cart / search.purchase) per query. */
  getFunnelByQuery(days = 30, limit = 50) {
    const since = new Date(Date.now() - days * 86_400_000);
    return this.db.execute<{ query: string; clicks: number; add_to_cart: number; purchases: number }>(sql`
      select lower(metadata->>'query') as query,
             count(*) filter (where event_name = 'search.clicked')::int as clicks,
             count(*) filter (where event_name = 'search.add_to_cart')::int as add_to_cart,
             count(*) filter (where event_name = 'search.purchase')::int as purchases
        from event_tracking
       where event_name in ('search.clicked', 'search.add_to_cart', 'search.purchase')
         and occurred_at >= ${since}
         and metadata ? 'query'
       group by 1
       order by 2 desc
       limit ${limit}`);
  }

  getTopSearches(days = 30, limit = 20) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    return this.db
      .select({
        query: searchAnalyticsDaily.query,
        searches: sql<number>`sum(${searchAnalyticsDaily.searchCount})`.as('searches'),
        clicks: sql<number>`sum(${searchAnalyticsDaily.clickCount})`.as('clicks'),
        zeroResults: sql<number>`sum(${searchAnalyticsDaily.zeroResultCount})`.as('zero_results'),
      })
      .from(searchAnalyticsDaily)
      .where(sql`${searchAnalyticsDaily.date} >= ${since.toISOString().slice(0, 10)}`)
      .groupBy(searchAnalyticsDaily.query)
      .orderBy(sql`sum(${searchAnalyticsDaily.searchCount}) desc`)
      .limit(limit);
  }

  getZeroResultSearches(limit = 20) {
    return this.db
      .select({
        query: searchAnalyticsDaily.query,
        zeroResults: sql<number>`sum(${searchAnalyticsDaily.zeroResultCount})`.as('zero_results'),
      })
      .from(searchAnalyticsDaily)
      .groupBy(searchAnalyticsDaily.query)
      .having(sql`sum(${searchAnalyticsDaily.zeroResultCount}) > 0`)
      .orderBy(sql`sum(${searchAnalyticsDaily.zeroResultCount}) desc`)
      .limit(limit);
  }

  // ─── Sync Queue ────────────────────────────────────────────────────────────

  enqueueSyncJob(d: typeof searchSyncQueue.$inferInsert) {
    return this.db.insert(searchSyncQueue).values(d).returning();
  }

  listPendingSyncJobs(limit = 100) {
    return this.db
      .select()
      .from(searchSyncQueue)
      .where(inArray(searchSyncQueue.status, ['pending', 'failed']))
      .orderBy(searchSyncQueue.createdAt)
      .limit(limit);
  }

  /**
   * A full rebuild reflects every product as of when it started, so per-row
   * sync jobs queued before then are redundant. Production carried ~12k such
   * rows from the months Meilisearch was disabled; without this they would
   * be re-enqueued 200 at a time on every boot, forever.
   */
  supersedePendingSyncJobs(before: Date) {
    return this.db
      .update(searchSyncQueue)
      .set({ status: 'completed', processedAt: new Date(), errorMessage: 'superseded by full rebuild', updatedAt: new Date() })
      .where(and(inArray(searchSyncQueue.status, ['pending', 'failed']), sql`${searchSyncQueue.createdAt} < ${before}`));
  }

  markSyncProcessing(id: string) {
    return this.db
      .update(searchSyncQueue)
      .set({
        status: 'processing',
        attempts: sql`${searchSyncQueue.attempts} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(searchSyncQueue.id, id));
  }

  markSyncCompleted(id: string) {
    return this.db
      .update(searchSyncQueue)
      .set({
        status: 'completed',
        processedAt: new Date(),
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where(eq(searchSyncQueue.id, id));
  }

  markSyncFailed(id: string, errorMessage: string) {
    return this.db
      .update(searchSyncQueue)
      .set({
        status: 'failed',
        errorMessage,
        updatedAt: new Date(),
      })
      .where(eq(searchSyncQueue.id, id));
  }

  listRecentSyncJobs(limit = 50) {
    return this.db
      .select()
      .from(searchSyncQueue)
      .orderBy(desc(searchSyncQueue.createdAt))
      .limit(limit);
  }
}
