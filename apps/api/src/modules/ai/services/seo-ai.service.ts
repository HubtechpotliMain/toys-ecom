import { Injectable, Logger, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { ClaudeClientService } from '../claude/claude-client.service';
import { AiRepository } from '../ai.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { normalizeSeoMetaFields } from '../gateway/parse-ai-json';
import { AiContentService } from './ai-content.service';
import { ProviderManagerService } from '../providers/provider-manager.service';
import { normalizeRobots } from '../../pim/dto/pim-write.dto';

export type SeoMetaField =
  | 'meta_title'
  | 'meta_description'
  | 'focus_keyword'
  | 'canonical_url'
  | 'og_title'
  | 'og_description'
  | 'robots'
  | 'twitter_card';

export const SEO_FULL_PACK_FIELDS: SeoMetaField[] = [
  'meta_title',
  'meta_description',
  'focus_keyword',
  'canonical_url',
  'og_title',
  'og_description',
  'robots',
  'twitter_card',
];

function ageLabel(ageMin: number | null | undefined, ageMax: number | null | undefined): string {
  if (ageMin == null && ageMax == null) return '';
  const minY = ageMin != null ? Math.floor(ageMin / 12) : null;
  const maxY = ageMax != null ? Math.floor(ageMax / 12) : null;
  if (minY != null && maxY != null) return `${minY}–${maxY} years`;
  if (minY != null) return `${minY}+ years`;
  if (maxY != null) return `up to ${maxY} years`;
  return '';
}

@Injectable()
export class SeoAiService {
  private readonly logger = new Logger(SeoAiService.name);

  constructor(
    private readonly repo: AiRepository,
    private readonly gateway: AiGatewayService,
    private readonly content: AiContentService,
    private readonly providers: ProviderManagerService,
    @Optional() private readonly claude?: ClaudeClientService,
  ) {}

  /** Claude answers SEO requests through the gateway when it is enabled. */
  private hasLiveProvider(): boolean {
    return this.providers.hasLiveProvider() || Boolean(this.claude?.enabled);
  }

  async generateProductMeta(
    productId: string,
    fields: SeoMetaField[],
    adminUserId: string,
  ) {
    if (!this.hasLiveProvider()) {
      throw new BadRequestException(
        'No live AI provider configured. Set OPENAI_API_KEY or GEMINI_API_KEY on Railway (AI_ALLOW_STUB must not replace real SEO).',
      );
    }

    const [product] = await this.repo.findProducts([productId]);
    if (!product) throw new NotFoundException('Product not found');

    const fieldList = fields.join(', ');
    const age = ageLabel(product.ageMin, product.ageMax);
    const variables = {
      productName: product.name,
      slug: product.slug,
      brandName: product.brandName ?? '',
      categoryName: product.categoryName ?? '',
      shortDescription: product.shortDescription ?? '',
      description: (product.description ?? '').slice(0, 800),
      ageGroup: age,
      priceInr: product.basePrice != null ? String(product.basePrice) : '',
      fields: fieldList,
      productId,
    };

    this.logger.log(
      JSON.stringify({
        msg: 'seo.generateProductMeta.start',
        productId,
        productName: product.name,
        brandName: variables.brandName,
        categoryName: variables.categoryName,
        fields: fieldList,
      }),
    );

    const inlinePrompt = `You are an expert e-commerce SEO specialist for an Indian toy store (Khilona Junction).
Generate UNIQUE, compelling SEO metadata for THIS specific product. Never use generic toy-store filler.
Return ONLY valid JSON with keys among: meta_title, meta_description, focus_keyword, canonical_url, og_title, og_description, robots, twitter_card.

Product Name: ${variables.productName}
Brand: ${variables.brandName || 'N/A'}
Category: ${variables.categoryName || 'N/A'}
Age group: ${variables.ageGroup || 'N/A'}
Price (INR): ${variables.priceInr || 'N/A'}
Slug: ${variables.slug}
Short Description: ${variables.shortDescription}
Description: ${variables.description}
Fields to generate: ${fieldList}

Rules:
- meta_title: 50-60 chars, MUST include distinctive product/brand words from the name above
- meta_description: 140-160 chars, specific benefits for THIS product, India-focused, end with a soft CTA
- focus_keyword: 1-3 word primary search phrase for THIS product
- canonical_url: path only like /products/${variables.slug} (no domain)
- og_title / og_description: social-optimized; may match meta with slight rewrite
- robots: usually "index,follow"
- twitter_card: usually "summary_large_image"
- Do not invent unrelated brands or categories
- Write in English
- Output ONE compact JSON object only. Keep strings short. No markdown fences.
Example: {"meta_title":"...","meta_description":"...","focus_keyword":"...","canonical_url":"/products/...","og_title":"...","og_description":"...","robots":"index,follow","twitter_card":"summary_large_image"}`;

    const runComplete = (opts: {
      promptSlug?: string;
      messages?: { role: 'user'; content: string }[];
      maxTokens: number;
    }) =>
      this.gateway.complete({
        module: 'seo',
        feature: 'product_meta',
        ...(opts.promptSlug ? { promptSlug: opts.promptSlug } : {}),
        ...(opts.messages ? { messages: opts.messages } : {}),
        ...(opts.promptSlug ? { variables } : {}),
        responseFormat: 'json',
        temperature: 0.2,
        // Seeded prompt used 512; Gemini thinking ate that budget → truncated JSON.
        maxTokens: opts.maxTokens,
        skipCache: true,
        userId: adminUserId,
        metadata: { entityType: 'product', entityId: productId },
      });

    let result;
    try {
      result = await runComplete({ promptSlug: 'seo.product_meta', maxTokens: 2048 });
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      const missingPrompt = /unknown prompt|no production version|prompt version not found/i.test(
        msg,
      );
      const badJson = /invalid json|unterminated string|expected json|empty content/i.test(msg);

      if (!missingPrompt && !badJson) {
        throw firstErr instanceof BadRequestException
          ? firstErr
          : new BadRequestException(msg);
      }

      this.logger.warn(
        `seo.product_meta retry via inline prompt (${missingPrompt ? 'missing template' : 'bad/truncated JSON'}: ${msg.slice(0, 180)})`,
      );
      try {
        result = await runComplete({
          messages: [{ role: 'user', content: inlinePrompt }],
          maxTokens: 4096,
        });
      } catch (retryErr) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        throw retryErr instanceof BadRequestException
          ? retryErr
          : new BadRequestException(retryMsg);
      }
    }

    if (result.provider === 'stub') {
      throw new BadRequestException(
        'AI stub provider was used. Configure OPENAI_API_KEY or GEMINI_API_KEY — stub SEO is identical for every product and is blocked.',
      );
    }

    const normalized = normalizeSeoMetaFields(
      (result.parsed ?? {}) as Record<string, unknown>,
    );
    const metaTitle = fields.includes('meta_title') ? normalized.meta_title : undefined;
    const metaDescription = fields.includes('meta_description')
      ? normalized.meta_description
      : undefined;
    const focusKeyword = fields.includes('focus_keyword') ? normalized.focus_keyword : undefined;
    const canonicalUrl =
      fields.includes('canonical_url')
        ? normalized.canonical_url || (variables.slug ? `/products/${variables.slug}` : undefined)
        : undefined;
    const ogTitle =
      fields.includes('og_title') ? normalized.og_title || metaTitle : undefined;
    const ogDescription =
      fields.includes('og_description') ? normalized.og_description || metaDescription : undefined;
    // Run the model's suggestion through the same normaliser the write DTO
    // uses — an LLM asked for a robots directive will occasionally volunteer
    // "noindex, nofollow" for a perfectly ordinary product.
    const robots = fields.includes('robots')
      ? (normalizeRobots(normalized.robots) ?? 'index,follow')
      : undefined;
    const twitterCard =
      fields.includes('twitter_card') ? normalized.twitter_card || 'summary_large_image' : undefined;

    const needsTitle = fields.includes('meta_title');
    const needsDescription = fields.includes('meta_description');
    if ((needsTitle && !metaTitle) || (needsDescription && !metaDescription)) {
      throw new BadRequestException(
        'AI returned empty SEO metadata. Check OPENAI_API_KEY / GEMINI_API_KEY and try again.',
      );
    }

    // Reject the known stub strings if they somehow leak through.
    if (
      metaTitle === 'Stub Meta Title for Toys' ||
      metaDescription === 'Stub meta description for premium toys in India.'
    ) {
      throw new BadRequestException(
        'Blocked stub SEO placeholders. Configure a live AI provider key on Railway.',
      );
    }

    this.logger.log(
      JSON.stringify({
        msg: 'seo.generateProductMeta.ok',
        productId,
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
        metaTitleLen: metaTitle?.length ?? 0,
        metaDescriptionLen: metaDescription?.length ?? 0,
      }),
    );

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

    return {
      history,
      drafts: drafts.flat(),
      correlationId: result.correlationId,
      provider: result.provider,
      model: result.model,
      metaTitle,
      metaDescription,
      focusKeyword,
      canonicalUrl,
      ogTitle,
      ogDescription,
      robots,
      twitterCard,
    };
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
    if (!this.hasLiveProvider()) {
      throw new BadRequestException(
        'No live AI provider configured. Set OPENAI_API_KEY or GEMINI_API_KEY on Railway.',
      );
    }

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
      responseFormat: 'json',
      temperature: 0.2,
      maxTokens: 2048,
      skipCache: true,
      userId: adminUserId,
      metadata: { pageType: input.pageType, path: input.path },
    });

    if (result.provider === 'stub') {
      throw new BadRequestException(
        'AI stub provider was used. Configure OPENAI_API_KEY or GEMINI_API_KEY.',
      );
    }

    const normalized = normalizeSeoMetaFields(
      (result.parsed ?? {}) as Record<string, unknown>,
    );
    const metaTitle = input.fields.includes('meta_title') ? normalized.meta_title : undefined;
    const metaDescription = input.fields.includes('meta_description')
      ? normalized.meta_description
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
      provider: result.provider,
      model: result.model,
    };
  }
}
