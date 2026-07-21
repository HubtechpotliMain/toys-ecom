import { Injectable, NotFoundException } from '@nestjs/common';
import { RecommendationGatewayService } from './recommendation-gateway.service';
import { CxRepository } from '../cx.repository';
import { AiGatewayService } from '../../ai/gateway/ai-gateway.service';

@Injectable()
export class SmartCollectionEngineService {
  constructor(
    private readonly recommendations: RecommendationGatewayService,
    private readonly repo: CxRepository,
    private readonly ai: AiGatewayService,
  ) {}

  async listCollections() {
    return this.repo.listSmartCollections(true);
  }

  async getCollection(
    slug: string,
    opts: { userId?: string; guestId?: string; limit?: number } = {},
  ) {
    const [collection] = await this.repo.findSmartCollection(slug);
    if (!collection || !collection.isActive) {
      throw new NotFoundException('Smart collection not found');
    }

    const strategy = collection.strategy;
    const config = (collection.config ?? {}) as Record<string, unknown>;

    if (strategy === 'recommended_for_you') {
      const result = await this.recommendations.getRecommendations('you_may_also_like', {
        userId: opts.userId,
        guestId: opts.guestId,
        limit: opts.limit ?? 12,
        surface: `smart:${slug}`,
      });
      return { collection, ...result };
    }

    const result = await this.recommendations.getRecommendations(strategy, {
      userId: opts.userId,
      guestId: opts.guestId,
      limit: opts.limit ?? 12,
      surface: `smart:${slug}`,
    });

    // Optional AI enrichment for learning/stem collections
    if ((strategy === 'learning_toys' || strategy === 'stem') && opts.userId) {
      try {
        await this.ai.complete({
          module: 'cx',
          feature: 'smart_collection',
          promptSlug: 'cx.smart_collection',
          variables: {
            strategy,
            config: JSON.stringify(config),
          },
          userId: opts.userId,
          responseFormat: 'json',
        });
      } catch {
        // non-blocking
      }
    }

    return { collection, ...result };
  }
}
