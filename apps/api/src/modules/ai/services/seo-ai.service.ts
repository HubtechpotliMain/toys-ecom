import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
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

    const fieldList = fields.join(', ');
    const inlinePrompt = `You are an expert e-commerce SEO specialist for an Indian toy store.
Generate compelling SEO metadata for a product. Return ONLY valid JSON with keys: meta_title, meta_description.
Product Name: ${product.name}
Slug: ${product.slug}
Short Description: ${product.shortDescription ?? ''}
Description: ${(product.description ?? '').slice(0, 600)}
Fields to generate: ${fieldList}
Rules:
- meta_title: 50-60 chars, include brand/product name, be compelling
- meta_description: 150-160 chars, include benefits, end with CTA
- Write in English, India-focused
Return JSON only, no markdown.`;

    let result;
    try {
      result = await this.gateway.complete({
        module: 'seo',
        feature: 'product_meta',
        promptSlug: 'seo.product_meta',
        variables: {
          productName: product.name,
          slug: product.slug,
          shortDescription: product.shortDescription ?? '',
          description: (product.description ?? '').slice(0, 600),
          fields: fieldList,
          productId,
        },
        temperature: 0.65,
        skipCache: true,
        userId: adminUserId,
        metadata: { entityType: 'product', entityId: productId },
      });
    } catch {
      // Fallback: use inline messages if prompt template not in DB
      result = await this.gateway.complete({
        module: 'seo',
        feature: 'product_meta',
        messages: [
          { role: 'user', content: inlinePrompt },
        ],
        responseFormat: 'json',
        temperature: 0.65,
        skipCache: true,
        userId: adminUserId,
        metadata: { entityType: 'product', entityId: productId },
      });
    }

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    const metaTitle = fields.includes('meta_title') ? (parsed.meta_title ?? '').trim() : undefined;
    const metaDescription = fields.includes('meta_description')
      ? (parsed.meta_description ?? '').trim()
      : undefined;

    const needsTitle = fields.includes('meta_title');
    const needsDescription = fields.includes('meta_description');
    if ((needsTitle && !metaTitle) || (needsDescription && !metaDescription)) {
      throw new BadRequestException(
        'AI returned empty SEO metadata. Check OPENAI_API_KEY / GEMINI_API_KEY and try again.',
      );
    }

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
      temperature: 0.65,
      skipCache: true,
      userId: adminUserId,
      metadata: { pageType: input.pageType, path: input.path },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    const metaTitle = input.fields.includes('meta_title') ? (parsed.meta_title ?? '').trim() : undefined;
    const metaDescription = input.fields.includes('meta_description')
      ? (parsed.meta_description ?? '').trim()
      : undefined;

    const needsTitle = input.fields.includes('meta_title');
    const needsDescription = input.fields.includes('meta_description');
    if ((needsTitle && !metaTitle) || (needsDescription && !metaDescription)) {
      throw new BadRequestException(
        'AI returned empty page SEO metadata. Check OPENAI_API_KEY / GEMINI_API_KEY and try again.',
      );
    }

    return {
      metaTitle,
      metaDescription,
      correlationId: result.correlationId,
    };
  }
}
