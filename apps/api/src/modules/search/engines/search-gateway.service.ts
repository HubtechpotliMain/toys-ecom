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
}

export interface MeiliSearchHit {
  id: string;
  _formatted?: Record<string, string>;
  [key: string]: unknown;
}

@Injectable()
export class SearchGatewayService {
  private readonly logger = new Logger(SearchGatewayService.name);
  private readonly client: MeiliSearch;

  constructor(private readonly config: AppConfigService) {
    this.client = new MeiliSearch({
      host: config.meilisearchHost,
      apiKey: config.meilisearchApiKey,
    });
  }

  getClient(): MeiliSearch {
    return this.client;
  }

  async healthCheck(): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
    const started = Date.now();
    try {
      await this.client.health();
      return { ok: true, latencyMs: Date.now() - started };
    } catch (err) {
      return { ok: false, error: String(err), latencyMs: Date.now() - started };
    }
  }

  async configureIndex(indexName: SearchIndexName) {
    const cfg = INDEX_CONFIG[indexName];
    const index = this.client.index(indexName);
    await index.updateSettings({
      searchableAttributes: cfg.searchableAttributes,
      filterableAttributes: cfg.filterableAttributes,
      sortableAttributes: cfg.sortableAttributes,
      typoTolerance: { enabled: true, minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 } },
    });
  }

  async configureAllIndexes() {
    for (const name of Object.values(SEARCH_INDEXES)) {
      try {
        await this.configureIndex(name);
      } catch (err) {
        this.logger.warn(`Failed to configure index ${name}: ${err}`);
      }
    }
  }

  async addDocuments(indexName: SearchIndexName, docs: Record<string, unknown>[]) {
    if (!docs.length) return;
    await this.client.index(indexName).addDocuments(docs, { primaryKey: 'id' });
  }

  async deleteDocument(indexName: SearchIndexName, id: string) {
    await this.client.index(indexName).deleteDocument(id);
  }

  async search<T extends MeiliSearchHit = MeiliSearchHit>(
    indexName: SearchIndexName,
    query: string,
    opts: MeiliSearchOptions = {},
  ) {
    const result = await this.client.index(indexName).search<T>(query, {
      filter: opts.filter,
      limit: opts.limit ?? 20,
      offset: opts.offset ?? 0,
      sort: opts.sort,
      attributesToHighlight: opts.attributesToHighlight ?? ['name', 'title', 'description'],
      attributesToCrop: opts.attributesToCrop ?? ['description', 'excerpt'],
      cropLength: opts.cropLength ?? 80,
    });
    return {
      hits: result.hits,
      total: result.estimatedTotalHits ?? result.hits.length,
      processingTimeMs: result.processingTimeMs,
    };
  }

  async getIndexStats(indexName: SearchIndexName) {
    try {
      const stats = await this.client.index(indexName).getStats();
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
    await this.client.index(SEARCH_INDEXES.products).updateSynonyms(synonyms);
  }

  async updateStopWords(words: string[]) {
    await this.client.index(SEARCH_INDEXES.products).updateStopWords(words);
  }
}
