import { Injectable } from '@nestjs/common';
import { SearchRepository } from '../search.repository';
import { SearchGatewayService } from './search-gateway.service';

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

  async syncToMeilisearch() {
    const rows = await this.repo.listSynonyms(true);
    const map: Record<string, string[]> = {};
    for (const row of rows) {
      const syns = Array.isArray(row.synonyms) ? (row.synonyms as string[]) : [];
      if (syns.length) map[row.term] = syns;
    }
    await this.gateway.updateSynonyms(map);
  }

  async syncStopWordsToMeilisearch() {
    const rows = await this.repo.listStopWords(true);
    await this.gateway.updateStopWords(rows.map((r) => r.word));
  }

  /** Seed default toy-store synonyms if none exist */
  async seedDefaults() {
    const existing = await this.repo.listSynonyms(true);
    if (existing.length) return { seeded: 0 };

    const defaults: Array<[string, string[]]> = [
      ['toy', ['toys', 'plaything', 'game']],
      ['lego', ['blocks', 'building blocks', 'construction toy']],
      ['doll', ['dolls', 'barbie', 'action figure']],
      ['puzzle', ['jigsaw', 'brain teaser']],
      ['gift', ['present', 'birthday gift']],
      ['kids', ['children', 'child', 'toddlers']],
      ['remote control', ['rc', 'remote car', 'drone']],
    ];

    for (const [term, synonyms] of defaults) {
      await this.repo.upsertSynonym({ term, synonyms, isActive: true });
    }
    await this.syncToMeilisearch();
    return { seeded: defaults.length };
  }
}
