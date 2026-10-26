import { Injectable } from '@nestjs/common';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { SearchService } from '../../search/search.service';
import { CustomerAiRepository } from './customer-ai.repository';

@Injectable()
export class AiSearchService {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly searchService: SearchService,
    private readonly repo: CustomerAiRepository,
  ) {}

  async search(query: string, userId?: string) {
    const started = Date.now();
    const result = await this.gateway.complete({
      module: 'search',
      feature: 'nl_intent',
      promptSlug: 'search.nl_intent',
      variables: { query },
      userId,
      metadata: { actor: 'customer' },
      skipCache: true,
    });

    const parsed = (result.parsed ?? {}) as Record<string, unknown>;
    const searchTerms = String(parsed.search_terms ?? query);
    const minPrice = parsed.min_price_inr != null ? Number(parsed.min_price_inr) : undefined;
    const maxPrice = parsed.max_price_inr != null ? Number(parsed.max_price_inr) : undefined;

    const searchResult = await this.searchService.search(searchTerms, { minPrice, maxPrice }, 20);
    const latencyMs = Date.now() - started;

    await this.repo.createSearchLog({
      query,
      parsedIntent: parsed,
      resultCount: searchResult.total,
      userId: userId ?? null,
      latencyMs,
    });

    return {
      // Search's own fields first: its `intent` (price/age read from the
      // words) must not replace the AI's parsed intent below.
      ...searchResult,
      intent: {
        summary: String(parsed.intent_summary ?? ''),
        searchTerms,
        categoryHint: parsed.category_hint ?? null,
        ageMinYears: parsed.age_min_years ?? null,
        ageMaxYears: parsed.age_max_years ?? null,
      },
      correlationId: result.correlationId,
    };
  }
}
