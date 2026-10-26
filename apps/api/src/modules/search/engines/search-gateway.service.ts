import { Injectable, Logger } from '@nestjs/common';
import { MeiliSearch, type MultiSearchQuery, type Settings } from 'meilisearch';
import { AppConfigService } from '../../../config/config.service';
import { INDEX_CONFIG, logicalIndexName, SEARCH_INDEXES, SearchIndexName } from '../search.constants';

export interface MeiliSearchOptions {
  filter?: string;
  limit?: number;
  offset?: number;
  sort?: string[];
  attributesToHighlight?: string[];
  attributesToCrop?: string[];
  cropLength?: number;
  facets?: string[];
  matchingStrategy?: 'all' | 'last' | 'frequency';
  attributesToRetrieve?: string[];
}

export interface MeiliSearchHit {
  id: string;
  _formatted?: Record<string, string>;
  [key: string]: unknown;
}

export interface GatewaySearchResult<T extends MeiliSearchHit = MeiliSearchHit> {
  hits: T[];
  total: number;
  processingTimeMs: number;
  facetDistribution: Record<string, Record<string, number>>;
}

/**
 * Thrown whenever the engine cannot answer — disabled, circuit open, timed out,
 * index missing, bad key. Callers catch THIS and fall back; a legitimate
 * zero-hit answer is a normal result, never an error. Conflating the two is
 * how a search outage turns into "No results for 'car'".
 */
export class SearchUnavailableError extends Error {
  constructor(
    message: string,
    readonly reason: 'disabled' | 'circuit_open' | 'timeout' | 'not_ready' | 'error',
  ) {
    super(message);
    this.name = 'SearchUnavailableError';
  }
}

/** A customer-facing search must answer in well under a second or not at all. */
const SEARCH_TIMEOUT_MS = 1200;
/** Index admin calls (settings, batches) — generous, never on a shopper's request path. */
const ADMIN_TIMEOUT_MS = 30_000;
/** Consecutive failures that open the circuit, and how long it stays open. */
const CIRCUIT_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 30_000;
/** How long a readiness answer is trusted before asking the engine again. */
const READINESS_TTL_MS = 30_000;

@Injectable()
export class SearchGatewayService {
  private readonly logger = new Logger(SearchGatewayService.name);
  private readonly client: MeiliSearch | null;
  readonly enabled: boolean;

  private consecutiveFailures = 0;
  private circuitOpenUntil = 0;
  private readiness: { ready: boolean; documents: number; checkedAt: number } | null = null;
  /** How many products SHOULD be indexed (from Postgres); set by IndexManagerService. */
  private expectedDocuments: (() => Promise<number>) | null = null;

  setExpectedDocumentsProvider(fn: () => Promise<number>) {
    this.expectedDocuments = fn;
  }

  constructor(private readonly config: AppConfigService) {
    this.enabled = config.searchEnabled;
    if (!this.enabled) {
      this.client = null;
      this.logger.warn(
        'Meilisearch disabled — using DB search fallback (set MEILISEARCH_HOST / SEARCH_ENABLED to enable)',
      );
      return;
    }
    this.client = new MeiliSearch({
      host: config.meilisearchHost,
      apiKey: config.meilisearchApiKey,
      timeout: ADMIN_TIMEOUT_MS,
    });
    // Host only — never the key.
    this.logger.log(`Meilisearch configured (${safeHost(config.meilisearchHost)})`);
  }

  getClient(): MeiliSearch | null {
    return this.client;
  }

  private requireClient(): MeiliSearch {
    if (!this.client) throw new SearchUnavailableError('Meilisearch disabled', 'disabled');
    return this.client;
  }

  // ─── Circuit breaker ───────────────────────────────────────────────────────

  /** True while recent failures say the engine is down; callers skip straight to the fallback. */
  get circuitOpen(): boolean {
    return Date.now() < this.circuitOpenUntil;
  }

  private recordSuccess() {
    this.consecutiveFailures = 0;
  }

  private recordFailure(err: unknown) {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= CIRCUIT_THRESHOLD && !this.circuitOpen) {
      this.circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
      this.readiness = null;
      this.logger.error(
        `Meilisearch circuit opened for ${CIRCUIT_OPEN_MS / 1000}s after ${this.consecutiveFailures} failures: ${describe(err)}`,
      );
    }
  }

  /** Guards every shopper-facing call: disabled/open circuit fail fast, slow calls are aborted. */
  private async guarded<T>(fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (!this.enabled || !this.client) throw new SearchUnavailableError('Meilisearch disabled', 'disabled');
    if (this.circuitOpen) throw new SearchUnavailableError('Meilisearch circuit open', 'circuit_open');
    const signal = AbortSignal.timeout(SEARCH_TIMEOUT_MS);
    // The race covers client calls that take no AbortSignal (getStats).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), SEARCH_TIMEOUT_MS + 50);
    });
    try {
      const result = await Promise.race([fn(signal), deadline]);
      this.recordSuccess();
      return result;
    } catch (err) {
      const api = apiErrorOf(err);
      if (api && api.status !== undefined && api.status < 500 && api.status !== 401 && api.status !== 403) {
        // The engine answered — it is up. A missing index or a rejected
        // request is not an outage and must not open the circuit (that once
        // pushed every product search onto the fallback because the small
        // blogs index did not exist yet).
        this.recordSuccess();
        throw new SearchUnavailableError(
          `Meilisearch rejected the request: ${api.code ?? api.status}`,
          api.code === 'index_not_found' ? 'not_ready' : 'error',
        );
      }
      this.recordFailure(err);
      const timedOut = signal.aborted || (err instanceof Error && /abort|timeout/i.test(err.message));
      throw new SearchUnavailableError(
        timedOut ? `Meilisearch timed out after ${SEARCH_TIMEOUT_MS}ms` : `Meilisearch error: ${describe(err)}`,
        timedOut ? 'timeout' : 'error',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // ─── Readiness ─────────────────────────────────────────────────────────────

  /**
   * Whether the products index exists and holds documents. A reachable but
   * EMPTY engine is not ready: answering from it would tell every shopper the
   * store has nothing — which is exactly what would have happened on the
   * first deploy with MEILISEARCH_HOST set, before any reindex had run.
   */
  async isReady(force = false): Promise<boolean> {
    if (!this.enabled || !this.client || this.circuitOpen) return false;
    if (!force && this.readiness && Date.now() - this.readiness.checkedAt < READINESS_TTL_MS) {
      return this.readiness.ready;
    }
    try {
      const stats = await this.guarded(() => this.requireClient().index(SEARCH_INDEXES.products).getStats());
      const docs = stats.numberOfDocuments;
      // "Has documents" is not enough: a live-sync upsert that lands before
      // the first full build creates the index with a handful of products.
      // Require (nearly) the whole visible catalogue.
      const expected = this.expectedDocuments ? await this.expectedDocuments().catch(() => 0) : 0;
      const ready = docs > 0 && (expected === 0 || docs >= Math.floor(expected * 0.9));
      this.readiness = { ready, documents: docs, checkedAt: Date.now() };
    } catch (err) {
      // A missing index is a 404 — "not ready", not an outage.
      if (/index_not_found|not found/i.test(describe(err))) this.recordSuccess();
      this.readiness = { ready: false, documents: 0, checkedAt: Date.now() };
    }
    return this.readiness.ready;
  }

  markNotReady() {
    this.readiness = null;
  }

  async healthCheck(): Promise<{
    ok: boolean;
    status: string;
    latencyMs?: number;
    error?: string;
    ready?: boolean;
    documents?: number;
    circuitOpen?: boolean;
  }> {
    if (!this.enabled || !this.client) {
      return { ok: false, status: 'offline', error: 'Meilisearch disabled' };
    }
    const started = Date.now();
    try {
      await this.client.health();
      const ready = await this.isReady(true);
      return {
        ok: true,
        status: ready ? 'healthy' : 'empty',
        latencyMs: Date.now() - started,
        ready,
        documents: this.readiness?.documents ?? 0,
        circuitOpen: this.circuitOpen,
      };
    } catch (err) {
      // Never echo raw client errors (they can carry the host URL) to a public endpoint.
      this.logger.warn(`Meilisearch health check failed: ${describe(err)}`);
      return { ok: false, status: 'offline', error: 'unreachable', latencyMs: Date.now() - started, circuitOpen: this.circuitOpen };
    }
  }

  // ─── Index administration (never on a shopper's request path) ──────────────

  settingsFor(indexName: SearchIndexName, extra: Partial<Settings> = {}): Settings {
    const cfg = INDEX_CONFIG[logicalIndexName(indexName)];
    return {
      searchableAttributes: cfg.searchableAttributes,
      filterableAttributes: cfg.filterableAttributes,
      sortableAttributes: cfg.sortableAttributes,
      ...(cfg.rankingRules ? { rankingRules: cfg.rankingRules } : {}),
      ...(cfg.displayedAttributes ? { displayedAttributes: cfg.displayedAttributes } : {}),
      typoTolerance: {
        enabled: true,
        // One typo from 5 letters (Meili's default): at 4, "lego" matched
        // "legs" and every 4-letter word had a dozen neighbours. Short typos
        // ("tedy", "dron") are handled by the spelling layer as a "did you
        // mean", where the shopper confirms them. Two typos from 8 letters.
        minWordSizeForTypos: { oneTypo: 5, twoTypos: 8 },
        disableOnAttributes: cfg.typoDisabledAttributes ?? [],
      },
      pagination: { maxTotalHits: 2000 },
      faceting: { maxValuesPerFacet: 100 },
      // Bounds the worst case on pathological queries; normal queries take <20ms.
      searchCutoffMs: 400,
      ...extra,
    };
  }

  /** Apply settings and wait for them — documents added before settings land would be indexed twice. */
  async applySettings(indexUid: string, settings: Settings) {
    const client = this.requireClient();
    const task = await client.index(indexUid).updateSettings(settings);
    await this.waitForTask(task.taskUid);
  }

  async configureIndex(indexName: SearchIndexName, extra: Partial<Settings> = {}) {
    if (!this.enabled) return;
    await this.applySettings(indexName, this.settingsFor(indexName, extra));
  }

  async configureAllIndexes(productExtra: Partial<Settings> = {}) {
    if (!this.enabled) return;
    for (const name of Object.values(SEARCH_INDEXES)) {
      try {
        await this.configureIndex(name, name === SEARCH_INDEXES.products ? productExtra : {});
      } catch (err) {
        this.logger.warn(`Failed to configure index ${name}: ${describe(err)}`);
      }
    }
  }

  async waitForTask(taskUid: number, timeOutMs = 120_000) {
    const task = await this.requireClient().waitForTask(taskUid, { timeOutMs, intervalMs: 100 });
    if (task.status !== 'succeeded') {
      throw new Error(`Meilisearch task ${taskUid} ${task.status}: ${task.error?.message ?? 'unknown error'}`);
    }
    return task;
  }

  /**
   * Live-sync writes. These enqueue and return; the caller is the background
   * search-sync worker, which retries on failure.
   */
  async addDocuments(indexName: string, docs: object[], opts: { wait?: boolean } = {}) {
    if (!this.enabled || !docs.length) return;
    const task = await this.requireClient().index(indexName).addDocuments(docs as Record<string, unknown>[], { primaryKey: 'id' });
    if (opts.wait) await this.waitForTask(task.taskUid);
  }

  async deleteDocument(indexName: string, id: string) {
    if (!this.enabled) return;
    await this.requireClient().index(indexName).deleteDocument(id);
  }

  async deleteDocuments(indexName: string, ids: string[]) {
    if (!this.enabled || !ids.length) return;
    await this.requireClient().index(indexName).deleteDocuments(ids);
  }

  async createIndex(uid: string) {
    const task = await this.requireClient().createIndex(uid, { primaryKey: 'id' });
    await this.waitForTask(task.taskUid);
  }

  async indexExists(uid: string): Promise<boolean> {
    try {
      await this.requireClient().getRawIndex(uid);
      return true;
    } catch (err) {
      if (/index_not_found|not found/i.test(describe(err))) return false;
      throw err;
    }
  }

  /** Atomically exchange two indexes' contents; readers never see a half-built index. */
  async swapIndexes(a: string, b: string) {
    const task = await this.requireClient().swapIndexes([{ indexes: [a, b] }]);
    await this.waitForTask(task.taskUid);
    this.readiness = null;
  }

  async deleteIndexIfExists(uid: string) {
    if (!this.enabled) return false;
    return this.requireClient().deleteIndexIfExists(uid);
  }

  async listIndexUids(): Promise<string[]> {
    const res = await this.requireClient().getRawIndexes({ limit: 100 });
    return res.results.map((r) => r.uid);
  }

  // ─── Shopper-facing reads ──────────────────────────────────────────────────

  async search<T extends MeiliSearchHit = MeiliSearchHit>(
    indexName: SearchIndexName,
    query: string,
    opts: MeiliSearchOptions = {},
  ): Promise<GatewaySearchResult<T>> {
    const result = await this.guarded((signal) =>
      this.requireClient()
        .index(indexName)
        .search<T>(
          query,
          {
            filter: opts.filter,
            limit: opts.limit ?? 20,
            offset: opts.offset ?? 0,
            sort: opts.sort,
            facets: opts.facets,
            matchingStrategy: opts.matchingStrategy,
            attributesToRetrieve: opts.attributesToRetrieve,
            attributesToHighlight: opts.attributesToHighlight ?? [],
            attributesToCrop: opts.attributesToCrop,
            cropLength: opts.cropLength,
          },
          { signal },
        ),
    );
    return {
      hits: result.hits,
      total: result.estimatedTotalHits ?? result.hits.length,
      processingTimeMs: result.processingTimeMs,
      facetDistribution: (result.facetDistribution ?? {}) as Record<string, Record<string, number>>,
    };
  }

  /** Several queries in one round-trip (autocomplete). */
  async multiSearch(queries: MultiSearchQuery[]): Promise<GatewaySearchResult[]> {
    const res = await this.guarded((signal) => this.requireClient().multiSearch({ queries }, { signal }));
    return res.results.map((r) => ({
      hits: r.hits as MeiliSearchHit[],
      total: r.estimatedTotalHits ?? r.hits.length,
      processingTimeMs: r.processingTimeMs,
      facetDistribution: (r.facetDistribution ?? {}) as Record<string, Record<string, number>>,
    }));
  }

  async getIndexStats(indexName: SearchIndexName) {
    if (!this.enabled) {
      return { indexName, numberOfDocuments: 0, isIndexing: false, fieldDistribution: {} };
    }
    try {
      const stats = await this.requireClient().index(indexName).getStats();
      return {
        indexName,
        numberOfDocuments: stats.numberOfDocuments,
        isIndexing: stats.isIndexing,
        fieldDistribution: stats.fieldDistribution,
      };
    } catch {
      return { indexName, numberOfDocuments: 0, isIndexing: false, fieldDistribution: {} };
    }
  }

  async getAllIndexStats() {
    return Promise.all(Object.values(SEARCH_INDEXES).map((name) => this.getIndexStats(name)));
  }

  async updateSynonyms(synonyms: Record<string, string[]>, indexUid: string = SEARCH_INDEXES.products) {
    if (!this.enabled) return;
    await this.requireClient().index(indexUid).updateSynonyms(synonyms);
  }

  async updateStopWords(words: string[], indexUid: string = SEARCH_INDEXES.products) {
    if (!this.enabled) return;
    await this.requireClient().index(indexUid).updateStopWords(words);
  }
}

/** HTTP status / Meili error code of an API error response, if that is what this is. */
function apiErrorOf(err: unknown): { status?: number; code?: string } | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as { name?: string; response?: { status?: number }; cause?: { code?: string }; code?: string };
  if (e.name !== 'MeiliSearchApiError' && !e.response?.status) return null;
  return { status: e.response?.status, code: e.cause?.code ?? e.code };
}

function describe(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  // Some client errors embed the request URL; keep logs free of hosts with credentials.
  return msg.replace(/https?:\/\/[^\s'"]+/g, '<meili>').slice(0, 300);
}

function safeHost(host: string) {
  try {
    return new URL(host).host;
  } catch {
    return '<invalid host>';
  }
}
