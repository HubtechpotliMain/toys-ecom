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

    const fieldList = fields.join(', ');
    const inlinePrompt = `You are an expert e-commerce content writer for an Indian toy store.
Generate product content for the given fields. Return ONLY valid JSON.
Product Name: ${product.name}
Slug: ${product.slug}
Short Description: ${product.shortDescription ?? ''}
Description: ${(product.description ?? '').slice(0, 800)}
Fields to generate: ${fieldList}
Return JSON with the requested fields as keys. Fields: name, short_description, description, product_tags.
- name: compelling product name (max 80 chars)
- short_description: 1-2 sentences (max 200 chars)
- description: rich product description (300-500 chars)
- product_tags: comma-separated tags (max 150 chars)
Return JSON only, no markdown.`;

    let result;
    try {
      result = await this.gateway.complete({
        module: 'product',
        feature: 'content_pack',
        promptSlug: 'product.content',
        variables: {
          productName: product.name,
          slug: product.slug,
          shortDescription: product.shortDescription ?? '',
          description: (product.description ?? '').slice(0, 800),
          fields: fieldList,
        },
        userId: adminUserId,
        metadata: { entityType: 'product', entityId: productId },
      });
    } catch {
      // Fallback: use inline messages if prompt template not in DB
      result = await this.gateway.complete({
        module: 'product',
        feature: 'content_pack',
        messages: [
          { role: 'user', content: inlinePrompt },
        ],
        responseFormat: 'json',
        userId: adminUserId,
        metadata: { entityType: 'product', entityId: productId },
      });
    }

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
