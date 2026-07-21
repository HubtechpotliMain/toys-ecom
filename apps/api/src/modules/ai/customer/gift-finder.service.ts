import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { SearchService } from '../../search/search.service';
import { CustomerAiRepository } from './customer-ai.repository';

export interface GiftFinderInput {
  age?: string;
  occasion?: string;
  budget?: string;
  interests?: string;
  notes?: string;
  correlationId?: string;
}

@Injectable()
export class GiftFinderService {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly search: SearchService,
    private readonly repo: CustomerAiRepository,
  ) {}

  async recommend(input: GiftFinderInput, userId?: string) {
    const correlationId = input.correlationId ?? randomUUID();
    const result = await this.gateway.complete({
      module: 'cx',
      feature: 'gift_finder',
      promptSlug: 'cx.gift_finder',
      variables: {
        age: input.age ?? '',
        occasion: input.occasion ?? '',
        budget: input.budget ?? '',
        interests: input.interests ?? '',
        notes: input.notes ?? '',
      },
      userId,
      correlationId,
      metadata: { actor: 'customer' },
      responseFormat: 'json',
    });

    const parsed = (result.parsed ?? {}) as Record<string, unknown>;
    const searchQuery = String(parsed.search_query ?? input.interests ?? input.occasion ?? 'toys');
    const maxPrice = parsed.max_price_inr != null ? Number(parsed.max_price_inr) : undefined;
    const minPrice = parsed.min_price_inr != null ? Number(parsed.min_price_inr) : undefined;

    const searchResult = await this.search.search(
      searchQuery,
      { minPrice, maxPrice },
      12,
    );

    await this.repo.createSearchLog({
      query: `gift-finder:${searchQuery}`,
      parsedIntent: parsed,
      resultCount: searchResult.total,
      userId: userId ?? null,
      latencyMs: result.latencyMs,
    });

    return {
      correlationId,
      explanation: String(parsed.explanation ?? 'Here are some gift ideas for you.'),
      chips: Array.isArray(parsed.chips) ? parsed.chips.map(String) : [],
      searchQuery,
      products: searchResult.products,
      total: searchResult.total,
    };
  }
}
