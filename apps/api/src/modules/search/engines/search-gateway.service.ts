import { Injectable, Logger } from '@nestjs/common';
import { MeiliSearch } from 'meilisearch';
import { AppConfigService } from '../../../config/config.service';
import { INDEX_CONFIG, SEARCH_INDEXES, SearchIndexName } from '../search.constants';

export interface MeiliSearchOptions {
  filter?: string;
  limit?: number;
  offset?: number;
  sort?: string[];
  attributesToHighlight?: string[];
  attributesToCrop?: string[];
  cropLength?: number;
  facets?: string[];
}

export interface MeiliSearchHit {
  id: string;
  _formatted?: Record<string, string>;
  [key: string]: unknown;
}

@Injectable()
export class SearchGatewayService {
  private readonly logger = new Logger(SearchGatewayService.name);
  private readonly client: MeiliSearch | null;
  readonly enabled: boolean;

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
    });
    this.logger.log(`Meilisearch connected (${config.meilisearchHost})`);
  }

  getClient(): MeiliSearch | null {
    return this.client;
  }

  private requireClient(): MeiliSearch {
    if (!this.client) {
      throw new Error('Meilisearch unavailable');
    }
    return this.client;
  }

  async healthCheck(): Promise<{ ok: boolean; status: string; latencyMs?: number; error?: string }> {
    if (!this.enabled || !this.client) {
      return { ok: false, status: 'offline', error: 'Meilisearch disabled' };
    }
    const started = Date.now();
    try {
      await this.client.health();
      return { ok: true, status: 'healthy', latencyMs: Date.now() - started };
    } catch (err) {
      return {
        ok: false,
        status: 'offline',
        error: String(err),
        latencyMs: Date.now() - started,
      };
    }
  }

  async configureIndex(indexName: SearchIndexName) {
    if (!this.enabled) return;
    const cfg = INDEX_CONFIG[indexName];
    const index = this.requireClient().index(indexName);
    await index.updateSettings({
      searchableAttributes: cfg.searchableAttributes,
      filterableAttributes: cfg.filterableAttributes,
      sortableAttributes: cfg.sortableAttributes,
      ...(cfg.rankingRules ? { rankingRules: cfg.rankingRules } : {}),
      ...(cfg.displayedAttributes ? { displayedAttributes: cfg.displayedAttributes } : {}),
      typoTolerance: { enabled: true, minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 } },
    });
  }

  async configureAllIndexes() {
    if (!this.enabled) return;
    for (const name of Object.values(SEARCH_INDEXES)) {
      try {
        await this.configureIndex(name);
      } catch (err) {
        this.logger.warn(`Failed to configure index ${name}: ${err}`);
      }
    }
  }

  async addDocuments(indexName: SearchIndexName, docs: Record<string, unknown>[]) {
    if (!this.enabled || !docs.length) return;
    await this.requireClient().index(indexName).addDocuments(docs, { primaryKey: 'id' });
  }

  async deleteDocument(indexName: SearchIndexName, id: string) {
    if (!this.enabled) return;
    await this.requireClient().index(indexName).deleteDocument(id);
  }

  async search<T extends MeiliSearchHit = MeiliSearchHit>(
    indexName: SearchIndexName,
    query: string,
    opts: MeiliSearchOptions = {},
  ) {
    if (!this.enabled) {
      throw new Error('Meilisearch unavailable');
    }
    const result = await this.requireClient().index(indexName).search<T>(query, {
      filter: opts.filter,
      limit: opts.limit ?? 20,
      offset: opts.offset ?? 0,
      sort: opts.sort,
      facets: opts.facets,
      attributesToHighlight: opts.attributesToHighlight ?? ['name', 'title', 'description'],
      attributesToCrop: opts.attributesToCrop ?? ['description', 'excerpt'],
      cropLength: opts.cropLength ?? 80,
    });
    return {
      hits: result.hits,
      total: result.estimatedTotalHits ?? result.hits.length,
      processingTimeMs: result.processingTimeMs,
      facetDistribution: result.facetDistribution ?? {},
    };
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

  async updateSynonyms(synonyms: Record<string, string[]>) {
    if (!this.enabled) return;
    await this.requireClient().index(SEARCH_INDEXES.products).updateSynonyms(synonyms);
  }

  async updateStopWords(words: string[]) {
    if (!this.enabled) return;
    await this.requireClient().index(SEARCH_INDEXES.products).updateStopWords(words);
  }
}
