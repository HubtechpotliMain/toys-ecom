import { Injectable, NotFoundException } from '@nestjs/common';
import { CatalogRepository } from '../../catalog/catalog.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';

@Injectable()
export class ShoppingAssistantService {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly catalog: CatalogRepository,
  ) {}

  async chat(message: string, context: string | undefined, userId?: string) {
    const result = await this.gateway.complete({
      module: 'cx',
      feature: 'shopping_assistant',
      promptSlug: 'cx.shopping_assistant',
      variables: {
        message,
        context: context ?? 'New conversation',
      },
      userId,
      metadata: { actor: 'customer' },
      skipCache: true,
    });

    const parsed = (result.parsed ?? {}) as Record<string, unknown>;
    const reply =
      typeof parsed.reply === 'string'
        ? parsed.reply
        : typeof parsed.answer === 'string'
          ? parsed.answer
          : result.content;

    return {
      reply: String(reply).trim(),
      escalate: Boolean(parsed.escalate),
      correlationId: result.correlationId,
    };
  }

  async answerProduct(productId: string, question: string, userId?: string) {
    const [product] = await this.catalog.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');

    const [variants, specs, reviews] = await Promise.all([
      this.catalog.getVariants(productId),
      this.catalog.getSpecifications(productId),
      this.catalog.listReviewsByProduct(productId, 3, 0, 'rating_desc'),
    ]);

    const specsText = specs.map((s) => `${s.specKey}: ${s.specValue}`).join('; ');
    const reviewsSummary =
      reviews.length > 0
        ? reviews.map((r) => `${r.rating}/5: ${(r.comment ?? '').slice(0, 80)}`).join(' | ')
        : 'No reviews yet';

    const result = await this.gateway.complete({
      module: 'cx',
      feature: 'product_assistant',
      promptSlug: 'cx.product_assistant',
      variables: {
        productName: product.name,
        slug: product.slug,
        description: (product.description ?? product.shortDescription ?? '').slice(0, 800),
        ageMin: String(product.ageMin ?? ''),
        ageMax: String(product.ageMax ?? ''),
        specs: specsText || 'Not specified',
        reviewsSummary,
        question,
      },
      userId,
      metadata: { actor: 'customer', productId, variantCount: variants.length },
      skipCache: true,
    });

    const parsed = (result.parsed ?? {}) as Record<string, unknown>;
    const answer =
      typeof parsed.answer === 'string' ? parsed.answer : result.content.replace(/^```json[\s\S]*$/m, '').trim();

    return {
      answer: String(answer).trim(),
      correlationId: result.correlationId,
      source: 'ai',
    };
  }
}
