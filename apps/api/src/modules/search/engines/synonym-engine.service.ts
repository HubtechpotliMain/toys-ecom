import { Injectable } from '@nestjs/common';
import { SEARCH_INDEXES } from '../search.constants';
import { SearchRepository } from '../search.repository';
import { buildMeiliSynonyms, pluralSynonyms } from '../text/curated-synonyms';
import { SearchGatewayService } from './search-gateway.service';

/**
 * Function words removed from both documents and queries. Generic shop words
 * ("toy", "kids") are NOT here — they are dropped from queries only, and only
 * when another word remains (see stripGenericWords), so "toys" alone still
 * means something.
 */
const BASE_STOP_WORDS = ['a', 'an', 'the', 'of', 'and', 'with', 'for', 'ke', 'liye', 'wala', 'wali', 'wale'];

@Injectable()
export class SynonymEngineService {
  constructor(
    private readonly repo: SearchRepository,
    private readonly gateway: SearchGatewayService,
  ) {}

  listSynonyms() {
    return this.repo.listSynonyms();
  }

  async upsertSynonym(term: string, synonyms: string[]) {
    const [row] = await this.repo.upsertSynonym({ term: term.toLowerCase(), synonyms, isActive: true });
    await this.syncToMeilisearch();
    return row;
  }

  async deleteSynonym(id: string) {
    await this.repo.deleteSynonym(id);
    await this.syncToMeilisearch();
  }

  listStopWords() {
    return this.repo.listStopWords();
  }

  async addStopWord(word: string) {
    const [row] = await this.repo.addStopWord({ word: word.toLowerCase(), isActive: true });
    await this.syncStopWordsToMeilisearch();
    return row;
  }

  async deleteStopWord(id: string) {
    await this.repo.deleteStopWord(id);
    await this.syncStopWordsToMeilisearch();
  }

  /** Taxonomy plurals + curated synonyms + admin rows, minus the never-reviewed boot seed. */
  async synonymMap(): Promise<Record<string, string[]>> {
    const [rows, taxonomyNames] = await Promise.all([
      this.repo.listSynonyms(true).catch(() => []),
      this.repo.listTaxonomyNames().catch(() => [] as string[]),
    ]);
    const curated = buildMeiliSynonyms(rows.map((r) => ({ term: r.term, synonyms: r.synonyms })));
    const plurals = pluralSynonyms(taxonomyNames);
    // Curated/admin entries win; plurals only fill gaps.
    for (const [term, list] of Object.entries(plurals)) {
      curated[term] = [...new Set([...(curated[term] ?? []), ...list])];
    }
    return curated;
  }

  async stopWords(): Promise<string[]> {
    const rows = await this.repo.listStopWords(true).catch(() => []);
    return [...new Set([...BASE_STOP_WORDS, ...rows.map((r) => r.word.toLowerCase())])];
  }

  /** Settings fragment applied with every products-index configure/rebuild. */
  async productSettingsExtra() {
    const [synonyms, stopWords] = await Promise.all([this.synonymMap(), this.stopWords()]);
    return { synonyms, stopWords };
  }

  async syncToMeilisearch() {
    await this.gateway.updateSynonyms(await this.synonymMap(), SEARCH_INDEXES.products);
  }

  async syncStopWordsToMeilisearch() {
    await this.gateway.updateStopWords(await this.stopWords(), SEARCH_INDEXES.products);
  }
}
