import { Injectable, NotFoundException } from '@nestjs/common';
import { AiRepository } from '../ai.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { AiContentService } from './ai-content.service';

export type SeoMetaField = 'meta_title' | 'meta_description';

@Injectable()
export class SeoAiService {
  constructor(
    private readonly repo: AiRepository,
    private readonly gateway: AiGatewayService,
    private readonly content: AiContentService,
  ) {}

  async generateProductMeta(
    productId: string,
    fields: SeoMetaField[],
    adminUserId: string,
  ) {
    const [product] = await this.repo.findProducts([productId]);
    if (!product) throw new NotFoundException('Product not found');

    const result = await this.gateway.complete({
      module: 'seo',
      feature: 'product_meta',
      promptSlug: 'seo.product_meta',
      variables: {
        productName: product.name,
        slug: product.slug,
        shortDescription: product.shortDescription ?? '',
        description: (product.description ?? '').slice(0, 600),
        fields: fields.join(', '),
      },
      userId: adminUserId,
      metadata: { entityType: 'product', entityId: productId },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    const metaTitle = fields.includes('meta_title') ? (parsed.meta_title ?? '').trim() : undefined;
    const metaDescription = fields.includes('meta_description')
      ? (parsed.meta_description ?? '').trim()
      : undefined;

    const [history] = await this.repo.createSeoHistory({
      entityType: 'product',
      entityId: productId,
      metaTitle: metaTitle || null,
      metaDescription: metaDescription || null,
      model: result.model,
      status: 'draft',
    });

    const drafts = [];
    if (metaTitle) {
      drafts.push(
        ...(await this.content.createDraft({
          entityType: 'product',
          entityId: productId,
          contentType: 'meta_title',
          content: metaTitle,
          status: 'draft',
          model: result.model,
          promptVersion: String(result.promptVersion ?? '1'),
          tokenCount: result.totalTokens,
        })),
      );
    }
    if (metaDescription) {
      drafts.push(
        ...(await this.content.createDraft({
          entityType: 'product',
          entityId: productId,
          contentType: 'meta_description',
          content: metaDescription,
          status: 'draft',
          model: result.model,
          promptVersion: String(result.promptVersion ?? '1'),
          tokenCount: result.totalTokens,
        })),
      );
    }

    return { history, drafts: drafts.flat(), correlationId: result.correlationId };
  }

  async generatePageMeta(
    input: {
      pageType: string;
      title: string;
      path: string;
      description?: string;
      fields: SeoMetaField[];
    },
    adminUserId: string,
  ) {
    const result = await this.gateway.complete({
      module: 'seo',
      feature: 'page_meta',
      promptSlug: 'seo.page_meta',
      variables: {
        pageType: input.pageType,
        title: input.title,
        path: input.path,
        description: (input.description ?? '').slice(0, 600),
        fields: input.fields.join(', '),
      },
      userId: adminUserId,
      metadata: { pageType: input.pageType, path: input.path },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    return {
      metaTitle: input.fields.includes('meta_title') ? (parsed.meta_title ?? '').trim() : undefined,
      metaDescription: input.fields.includes('meta_description')
        ? (parsed.meta_description ?? '').trim()
        : undefined,
      correlationId: result.correlationId,
    };
  }
}
