import { Injectable, NotFoundException } from '@nestjs/common';
import { AiRepository } from '../ai.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { AiContentService } from './ai-content.service';

export type ProductContentField = 'name' | 'short_description' | 'description' | 'product_tags';

@Injectable()
export class ProductAiService {
  constructor(
    private readonly repo: AiRepository,
    private readonly gateway: AiGatewayService,
    private readonly content: AiContentService,
  ) {}

  async generateContent(
    productId: string,
    fields: ProductContentField[],
    adminUserId: string,
  ) {
    const [product] = await this.repo.findProducts([productId]);
    if (!product) throw new NotFoundException('Product not found');

    const result = await this.gateway.complete({
      module: 'product',
      feature: 'content_pack',
      promptSlug: 'product.content',
      variables: {
        productName: product.name,
        slug: product.slug,
        shortDescription: product.shortDescription ?? '',
        description: (product.description ?? '').slice(0, 800),
        fields: fields.join(', '),
      },
      userId: adminUserId,
      metadata: { entityType: 'product', entityId: productId },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    const drafts = [];
    const promptVersion = String(result.promptVersion ?? '1');

    for (const field of fields) {
      const v = (parsed[field] ?? '').trim();
      if (!v) continue;
      drafts.push(
        ...(await this.content.createDraft({
          entityType: 'product',
          entityId: productId,
          contentType: field,
          content: v,
          status: 'draft',
          model: result.model,
          promptVersion,
          tokenCount: result.totalTokens,
        })),
      );
    }

    return { drafts: drafts.flat(), correlationId: result.correlationId };
  }
}
