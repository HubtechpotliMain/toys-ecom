import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnModuleInit, Optional, Inject, forwardRef } from '@nestjs/common';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { CatalogRepository } from '../catalog/catalog.repository';
import { SEARCH_INDEXES, SearchFilters, type SearchIndexName } from './search.constants';
import { SearchGatewayService } from './engines/search-gateway.service';
import { IndexManagerService } from './engines/index-manager.service';
import { isSensitiveQuery, SearchAnalyticsService } from './engines/search-analytics.service';
import { SearchCacheService } from './engines/search-cache.service';
import { RankingEngineService } from './engines/ranking-engine.service';
import { SynonymEngineService } from './engines/synonym-engine.service';
import { ProductRetrievalService, type RetrievalResult, type SearchEngineName } from './engines/product-retrieval.service';
import { isMeaningfulBrand, SearchVocabularyService } from './engines/search-vocabulary.service';
import { CxEventPublisher } from '../cx/events/cx-event.publisher';
import { MetricsEngineService } from '../performance/engines/metrics-engine.service';
import { flagEnabled } from '../../common/utils/feature-flags';
import { rewriteHindiScript } from './text/hindi-lexicon';
import { hashKey, isJunkQuery, normalizeQuery, tokenize } from './text/search-normalize';
import { sanitizeFilters } from './text/search-filter';
import { applyCorrection, planQuery, type QueryPlan } from './text/query-plan';
import { HIGH_CONFIDENCE } from './text/spell-corrector';
import { isBlockedQuery, relatedSuggestionsFor } from './text/curated-synonyms';
import { clamp, EMPTY_ENTITIES, emptySearchResponse, type SearchCorrection, type SearchOptions } from './search-response';

export type { SearchCorrection, SearchOptions } from './search-response';

type MatchingStrategy = 'all' | 'last' | 'frequency';
type RunSearch = (text: string, matchingStrategy?: MatchingStrategy) => Promise<RetrievalResult>;

export const MAX_PAGE_SIZE = 48;
/** Meilisearch `maxTotalHits` is 2000; pages past it would be empty anyway. */
const MAX_OFFSET = 1950;
/** Bump when the response shape changes so stale cached entries are not served. */
const CACHE_VERSION = 'v3';

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly gateway: SearchGatewayService,
    private readonly indexManager: IndexManagerService,
    private readonly analytics: SearchAnalyticsService,
    private readonly cache: SearchCacheService,
    private readonly ranking: RankingEngineService,
    private readonly synonyms: SynonymEngineService,
    private readonly catalog: CatalogRepository,
    private readonly retrieval: ProductRetrievalService,
    private readonly vocabulary: SearchVocabularyService,
    @Optional() @Inject(forwardRef(() => CxEventPublisher))
    private readonly cxEvents?: CxEventPublisher,
    @Optional() private readonly perfMetrics?: MetricsEngineService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'SearchService', async () => {
      if (!this.gateway.enabled) return;
      // Settings first (cheap, idempotent), then — in the background, never
      // blocking boot — build the index if this engine has never been filled.
      await this.gateway.configureAllIndexes(await this.synonyms.productSettingsExtra());
      const started = new Date();
      void this.indexManager
        .bootstrapIfEmpty()
        .then((rebuilt) => (rebuilt ? this.indexManager.supersedeStaleSyncJobs(started) : undefined))
        .catch((err) => this.logger.warn(`Search index bootstrap failed (fallback stays active): ${String(err)}`));
    });
  }

  /**
   * Full product search for the results page (and the mobile app, and the AI
   * gift finder). `opts` present = a shopper's search, which is logged; the
   * AI callers pass none and keep their own logs.
   */
  async search(q: string, rawFilters?: SearchFilters, limit = 20, offset = 0, opts?: SearchOptions) {
    const started = Date.now();
    const query = normalizeQuery(q);
    const pageSize = clamp(Math.trunc(limit) || 20, 1, MAX_PAGE_SIZE);
    const from = clamp(Math.trunc(offset) || 0, 0, MAX_OFFSET);

    // Raw first: normalising strips the braces of the crawler template.
    if (isJunkQuery(typeof q === 'string' ? q : '') || isJunkQuery(query)) {
      const trending = await this.getTrendingQueries(6);
      return emptySearchResponse(query, trending, this.gateway.enabled ? 'meilisearch' : 'database');
    }

    // Staged rollout: stable per visitor; on outside production unless switched off.
    const hinglishV2 = opts?.hinglishV2 ?? flagEnabled('SEARCH_HINGLISH_V2', opts?.guestId ?? opts?.userId);

    // What the engine will actually be asked, once Hindi script is read into Latin letters.
    const reading = hinglishV2 ? rewriteHindiScript(query).text : query;
    if (reading !== query && isJunkQuery(reading)) {
      // Signs with no sound ("ॐॐ") read as nothing: an empty search would return the whole catalogue.
      return emptySearchResponse(query, await this.getTrendingQueries(6), this.gateway.enabled ? 'meilisearch' : 'database');
    }

    // A search is counted once, when its first page is asked for. Page 2 and
    // later batches of the same search are not new searches: counting them
    // inflated every search number (and would explode with continuous
    // loading). The id lets the storefront refer to this search in later
    // events (a click, a view) without repeating the shopper's words.
    //
    // Shoppers do paste phone numbers, emails and order numbers into the box.
    // Those are never logged, in any table: the check runs on the text as
    // typed, because normalising removes the "@" that marks an email.
    const searchId = opts && from === 0 && !isSensitiveQuery(typeof q === 'string' ? q : '') ? randomUUID() : undefined;

    if (isBlockedQuery(query) || isBlockedQuery(reading)) {
      // Logged (a store owner should know people search for this), never matched.
      if (searchId) this.track(query, 0, Date.now() - started, {}, null, opts!, searchId);
      return emptySearchResponse(query, [], this.gateway.enabled ? 'meilisearch' : 'database');
    }

    let filters = sanitizeFilters(rawFilters);
    filters = await this.resolveAgeSlug(filters);

    const cacheKey = hashKey([CACHE_VERSION, query, filters, pageSize, from, !!opts?.exact, hinglishV2]);
    type Response = Awaited<ReturnType<SearchService['execute']>>;
    const cached = await this.cache.get<Response>('results', cacheKey).catch(() => null);
    if (cached) {
      const latencyMs = Date.now() - started;
      this.perfMetrics?.recordLatency('search_latency', latencyMs);
      // Cached or not, a shopper searched: it still counts.
      if (searchId) this.track(query, cached.total, latencyMs, filters, cached.correction, opts!, searchId);
      return { ...cached, latencyMs, searchId };
    }

    const plan = planQuery(query, filters, await this.vocabulary.getCorrector().catch(() => null), { hinglishV2 });
    const response = await this.execute(plan, pageSize, from, opts);
    const latencyMs = Date.now() - started;
    response.latencyMs = latencyMs;
    this.perfMetrics?.recordLatency('search_latency', latencyMs);
    if (searchId) this.track(query, response.total, latencyMs, filters, response.correction, opts!, searchId);

    // A degraded answer is not cached: when the engine recovers, the next
    // request should get engine results, not a minute of fallback ones.
    if (!response.degraded) await this.cache.set('results', cacheKey, response).catch(() => undefined);
    // Added after caching: the id belongs to this request, not to the cached answer.
    return { ...response, searchId };
  }

  private async execute(plan: QueryPlan, limit: number, offset: number, opts?: SearchOptions) {
    // Whole words first; only if that finds nothing, let the last word be a
    // prefix ("demon sla" submitted from the box mid-word).
    const run: RunSearch = async (text, matchingStrategy = 'all') => {
      const base = { text, filters: plan.filters, limit, offset, facets: offset === 0, matchingStrategy };
      const exact = await this.retrieval.retrieve({ ...base, prefixLastWord: false });
      // A relaxed (`frequency`) pass already matches loosely; a prefix retry would only add a call.
      if (exact.engine !== 'meilisearch' || !text || matchingStrategy === 'frequency') return exact;
      // A very short last word with almost no whole-word hits ("dro", "rc c")
      // was almost certainly cut off mid-word.
      const last = text.split(' ').pop() ?? '';
      if (exact.total >= 3 || (exact.total > 0 && last.length > 3)) return exact;
      const prefix = await this.retrieval.retrieve({ ...base, prefixLastWord: true });
      return prefix.total > exact.total ? prefix : exact;
    };

    let correction: SearchCorrection | null = null;
    let effectiveQuery = plan.text;
    let result: RetrievalResult;
    const c = plan.correction;

    if (c && c.confidence >= HIGH_CONFIDENCE && !opts?.exact) {
      // Confident typo: search what they meant, offer what they typed.
      result = await run(c.corrected!);
      if (result.total > 0) {
        correction = { mode: 'auto', original: plan.query, corrected: applyCorrection(plan.latin, c) };
        effectiveQuery = c.corrected!;
      } else {
        result = await run(plan.text);
      }
    } else {
      result = await run(plan.text);
      if (c) {
        if (result.total === 0) {
          // Not confident enough to swap the results — but tell them it exists.
          const alt = await run(c.corrected!);
          if (alt.total > 0) {
            correction = { mode: 'suggest', original: plan.query, corrected: applyCorrection(plan.latin, c), resultCount: alt.total };
          }
        } else if (c.confidence >= 0.5) {
          correction = { mode: 'suggest', original: plan.query, corrected: applyCorrection(plan.latin, c) };
        }
      }
    }

    // A brand or product the store does not carry ("hot wheels") gets an
    // honest pointer to what it does carry — even when a few products match
    // the words incidentally ("hot rod … chrome wheels"). Otherwise, for
    // multi-word zero-result queries, a clearly labelled partial match.
    const related = relatedSuggestionsFor(plan.text || plan.latin);
    let relaxed = false;
    if (result.total === 0 && !related.length && !correction) {
      if (!plan.hinglishV2) {
        // The pre-Nov-2026 relaxed pass, kept byte-for-byte while the rollout flag is off.
        if (offset === 0 && tokenize(plan.text).length >= 2) {
          const partial = await run(plan.text, 'last');
          if (partial.total > 0) {
            result = partial;
            relaxed = true;
          }
        }
      } else {
        const recovered = await this.recover(plan, run, !!opts?.exact);
        if (recovered) {
          result = recovered.result;
          relaxed = true;
          if (recovered.corrected) {
            correction = { mode: 'auto', original: plan.query, corrected: applyCorrection(plan.latin, c!) };
            effectiveQuery = c!.corrected!;
          } else if (recovered.intentOnly) {
            effectiveQuery = '';
          }
        }
      }
    }

    const rules = await this.ranking.listRules().catch(() => []);
    const ids = this.ranking.applyRules(effectiveQuery, result.ids, rules);
    const products = await this.hydrate(ids);

    const [entities, trending] = await Promise.all([
      offset === 0 ? this.entitySearch(effectiveQuery || plan.latin, result) : Promise.resolve(EMPTY_ENTITIES),
      result.total === 0 ? this.getTrendingQueries(6) : Promise.resolve([] as string[]),
    ]);

    return {
      products,
      ...entities,
      suggestions: products.slice(0, 5).map((p) => p.name),
      trending,
      query: plan.query,
      effectiveQuery,
      total: result.total,
      latencyMs: 0,
      processingTimeMs: result.processingTimeMs,
      page: Math.floor(offset / limit) + 1,
      pageSize: limit,
      totalPages: Math.ceil(result.total / limit),
      correction,
      understood: plan.understood,
      relaxed,
      related,
      intent: plan.intent
        ? {
            labels: plan.intent.labels,
            minPrice: plan.intent.minPrice,
            maxPrice: plan.intent.maxPrice,
            ageMonths: plan.intent.ageMonths,
          }
        : null,
      engine: result.engine,
      degraded: result.degraded,
    };
  }

  /**
   * Nothing matched every word. Rather than a dead end, find the closest
   * honest answer, in this order, and let the caller label it as partial:
   *
   * 1. Drop the words that cannot help: ones the catalogue vocabulary does
   *    not know, and bare numbers (`informativeText`). That works on both
   *    engines. If the words that are left still do not all appear together,
   *    Meilisearch's `frequency` strategy relaxes further. The old `last`
   *    strategy dropped the LAST word, and in Hinglish the product noun comes
   *    last ("ladko ke liye bandook"). `frequency` alone is not enough: it
   *    keeps rare words, so "stem toys 8+" kept "8" and lost "stem".
   * 2. The same on the corrected spelling, when a correction exists that we
   *    are allowed to apply ("tedy ber" -> "teddy ber" -> teddies).
   * 3. The filters alone: "5 saal ke bacche ke liye khilona" has an age we
   *    understood even if the remaining word matched nothing.
   *
   * At most three extra engine calls (one per step), and only on a query
   * that would otherwise show nothing.
   */
  private async recover(
    plan: QueryPlan,
    run: RunSearch,
    exact: boolean,
  ): Promise<{ result: RetrievalResult; corrected?: boolean; intentOnly?: boolean } | null> {
    // One engine call per spelling: the informative words, relaxed further
    // by the engine if even those do not all appear together.
    const relax = async (text: string, informative: string): Promise<RetrievalResult | null> => {
      const target = informative || text;
      if (target === text && tokenize(text).length < 2) return null;
      const partial = await run(target, 'frequency');
      return partial.total > 0 ? partial : null;
    };

    const direct = await relax(plan.text, plan.knownText);
    if (direct) return { result: direct };

    const c = plan.correction;
    if (c?.corrected && !plan.correctionIsGuess && !exact) {
      const viaCorrection = await relax(c.corrected, plan.correctedKnownText);
      if (viaCorrection) return { result: viaCorrection, corrected: true };
    }

    const f = plan.filters;
    const hasIntentFilter = !!plan.intent && (f.maxPrice !== undefined || f.minPrice !== undefined || f.ageMin !== undefined);
    if (plan.text && hasIntentFilter) {
      const byIntent = await run('');
      if (byIntent.total > 0) return { result: byIntent, intentOnly: true };
    }
    return null;
  }

  /** Product cards from Postgres, in the engine's order; drops anything no longer visible. */
  private async hydrate(ids: string[]) {
    if (!ids.length) return [];
    const rank = new Map(ids.map((id, i) => [id, i]));
    const rows = (await this.catalog.listProducts({ productIds: ids, limit: ids.length, offset: 0 })).sort(
      (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
    );
    return this.catalog.mapToSearchViews(rows);
  }

  /**
   * Categories, brands, collections and blog posts for the results page.
   * Categories come from the product facets — the categories THESE results
   * are in, with counts — instead of a second full-table read per search.
   */
  private async entitySearch(query: string, result: RetrievalResult) {
    const taxonomy = await this.vocabulary.taxonomy();
    const qLower = query.toLowerCase();

    let facetCategories = Object.entries(result.categoryCounts)
      .map(([slug, count]) => {
        const t = taxonomy.bySlug.get(slug);
        return t ? { slug, name: t.name, href: t.href, count, kind: t.kind } : null;
      })
      .filter((v): v is NonNullable<typeof v> => v !== null)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
    if (!facetCategories.length && qLower) {
      // Fallback engine: no facets, so match names the cheap way, from memory.
      facetCategories = taxonomy.list
        .filter((t) => t.name.toLowerCase().includes(qLower))
        .slice(0, 6)
        .map((t) => ({ slug: t.slug, name: t.name, href: t.href, count: 0, kind: t.kind }));
    }

    const canUseEngine = result.engine === 'meilisearch';
    const [brandHits, collectionHits, blogHits] = canUseEngine
      ? await Promise.all([
          this.searchIndexSafe(SEARCH_INDEXES.brands, query, 5, 'isActive = true'),
          this.searchIndexSafe(SEARCH_INDEXES.collections, query, 5, 'isActive = true'),
          this.searchIndexSafe(SEARCH_INDEXES.blogs, query, 3, 'isPublished = true'),
        ])
      : [[], [], []];

    const brands = canUseEngine
      ? brandHits
      : (await this.catalog.listBrands().catch(() => []))
          .filter((b) => b.isActive && b.name.toLowerCase().includes(qLower))
          .slice(0, 5);

    return {
      // `categories` keeps its historical shape (top-level categories only —
      // the mobile app links them by slug); `facets.categories` is the full
      // category + subcategory list with real links and counts.
      categories: facetCategories
        .filter((c) => c.kind === 'category')
        .slice(0, 5)
        .map((c) => ({ id: taxonomy.bySlug.get(c.slug)?.id ?? c.slug, name: c.name, slug: c.slug, description: null, imageUrl: null })),
      brands: brands
        .filter((b) => isMeaningfulBrand(String(b.name ?? '')))
        .map((b) => ({ id: String(b.id), name: String(b.name), slug: String(b.slug), description: (b.description as string) ?? null, logoUrl: (b.logoUrl as string) ?? null })),
      collections: collectionHits.map((c) => ({
        id: c.id as string,
        name: c.name as string,
        slug: c.slug as string,
        description: (c.description as string) ?? null,
      })),
      blogs: blogHits.map((b) => ({
        id: b.id as string,
        title: b.title as string,
        slug: b.slug as string,
        excerpt: (b.excerpt as string) ?? null,
        coverImageUrl: (b.coverImageUrl as string) ?? null,
      })),
      facets: { categories: facetCategories },
    };
  }

  private async searchIndexSafe(indexName: SearchIndexName, query: string, limit: number, filter?: string) {
    try {
      const result = await this.gateway.search(indexName, query, { limit, filter });
      return result.hits;
    } catch {
      return [];
    }
  }

  private async resolveAgeSlug(filters: SearchFilters): Promise<SearchFilters> {
    if (!filters.ageSlug || filters.ageMin !== undefined || filters.ageMax !== undefined) return filters;
    // Same resolution as CatalogService.resolveAgeBand: months from the dimension metadata.
    const [dim] = await this.catalog.findAgeDimension(filters.ageSlug).catch(() => []);
    const meta = (dim?.metadata ?? null) as Record<string, unknown> | null;
    if (meta && typeof meta.ageMin === 'number' && typeof meta.ageMax === 'number') {
      return { ...filters, ageMin: meta.ageMin, ageMax: meta.ageMax };
    }
    return filters;
  }

  private track(
    query: string,
    resultCount: number,
    latencyMs: number,
    filters: SearchFilters,
    correction: SearchCorrection | null,
    opts: SearchOptions,
    searchId: string,
  ) {
    // Off the critical path: the shopper's results never wait on analytics.
    void this.analytics
      .trackSearch({
        id: searchId,
        query,
        resultCount,
        latencyMs,
        filters: { ...filters, ...(correction ? { correction: correction.mode, corrected: correction.corrected } : {}) },
        userId: opts.userId,
        guestId: opts.guestId,
        sessionId: opts.sessionId,
        source: opts.source,
      })
      .catch(() => null);
    this.cxEvents?.emit({
      eventType: 'search.performed',
      userId: opts.userId,
      guestId: opts.guestId,
      sessionId: opts.sessionId,
      brandId: filters.brandId,
      payload: { searchId, query, resultCount, filters },
    });
  }

  // ─── Trending / analytics ──────────────────────────────────────────────────

  async getTrendingQueries(limit: number): Promise<string[]> {
    const cached = await this.cache.get<string[]>('trending', String(limit)).catch(() => null);
    if (cached) return cached;
    const popular = await this.vocabulary.popularQueries().catch(() => []);
    const list = popular.slice(0, limit).map((p) => p.query);
    await this.cache.set('trending', String(limit), list, 600).catch(() => undefined);
    return list;
  }

  async getTrending(limit = 10) {
    return (await this.getTrendingQueries(limit)).map((query) => ({ query }));
  }

  trackClick(query: string, opts?: { productId?: string; position?: number; userId?: string; sessionId?: string }) {
    return this.analytics.trackClick(query, opts);
  }

  trackEvent(event: Parameters<SearchAnalyticsService['trackEvent']>[0]) {
    return this.analytics.trackEvent(event);
  }

  getAnalyticsDashboard(days?: number) {
    return this.analytics.getDashboard(days);
  }

  // ─── Index management (delegates) ────────────────────────────────────────────

  private async bumpSearchCache(source: string) {
    await this.cache.invalidateAllSearch(source);
  }

  async syncProduct(productId: string) {
    const result = await this.indexManager.syncProduct(productId);
    await this.bumpSearchCache('sync_product');
    return result;
  }

  async deleteProduct(productId: string) {
    const result = await this.indexManager.deleteProduct(productId);
    await this.bumpSearchCache('delete_product_index');
    return result;
  }

  async reindexAll() {
    const started = new Date();
    const result = await this.indexManager.reindexAll();
    await this.indexManager.supersedeStaleSyncJobs(started);
    this.vocabulary.invalidate();
    await this.bumpSearchCache('reindex_all');
    return result;
  }

  async reindexIndex(indexName: string) {
    const result = await this.indexManager.reindexIndex(indexName);
    this.vocabulary.invalidate();
    await this.bumpSearchCache(`reindex_${indexName}`);
    return result;
  }

  getIndexStatus() {
    return this.indexManager.getIndexStatus();
  }

  listIndexJobs() {
    return this.indexManager.listJobs();
  }

  getHealth() {
    return this.gateway.healthCheck();
  }

  // ─── Synonyms & rules (delegates) ──────────────────────────────────────────

  listSynonyms() { return this.synonyms.listSynonyms(); }
  async upsertSynonym(term: string, synonyms: string[]) {
    const result = await this.synonyms.upsertSynonym(term, synonyms);
    this.vocabulary.invalidate();
    await this.bumpSearchCache('upsert_synonym');
    return result;
  }
  async deleteSynonym(id: string) {
    const result = await this.synonyms.deleteSynonym(id);
    this.vocabulary.invalidate();
    await this.bumpSearchCache('delete_synonym');
    return result;
  }
  listStopWords() { return this.synonyms.listStopWords(); }
  async addStopWord(word: string) {
    const result = await this.synonyms.addStopWord(word);
    await this.bumpSearchCache('add_stop_word');
    return result;
  }
  async deleteStopWord(id: string) {
    const result = await this.synonyms.deleteStopWord(id);
    await this.bumpSearchCache('delete_stop_word');
    return result;
  }
  listRules() { return this.ranking.listRules(); }
  async createRule(data: Record<string, unknown>) {
    const result = await this.ranking.createRule(data);
    await this.bumpSearchCache('create_rank_rule');
    return result;
  }
  async updateRule(id: string, data: Record<string, unknown>) {
    const result = await this.ranking.updateRule(id, data);
    await this.bumpSearchCache('update_rank_rule');
    return result;
  }
  async deleteRule(id: string) {
    const result = await this.ranking.deleteRule(id);
    await this.bumpSearchCache('delete_rank_rule');
    return result;
  }
}
