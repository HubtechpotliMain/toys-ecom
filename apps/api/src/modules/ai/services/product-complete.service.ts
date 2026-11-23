import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';
import { productWriterPrompt } from '../prompts/templates/pim-prompts';
import { AiRepository } from '../ai.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { AiContentService } from './ai-content.service';
import { ImageAiService } from './image-ai.service';
import { ProviderManagerService } from '../providers/provider-manager.service';
import { PimService } from '../../pim/pim.service';
import { PimRepository } from '../../pim/pim.repository';

function ageLabel(ageMin: number | null | undefined, ageMax: number | null | undefined): string {
  if (ageMin == null && ageMax == null) return '';
  const minY = ageMin != null ? Math.floor(ageMin / 12) : null;
  const maxY = ageMax != null ? Math.floor(ageMax / 12) : null;
  if (minY != null && maxY != null) return `${minY}–${maxY} years`;
  if (minY != null) return `${minY}+ years`;
  if (maxY != null) return `up to ${maxY} years`;
  return '';
}

type CompleteDraft = {
  title?: string;
  subtitle?: string;
  description?: string;
  summary?: string;
  key_features?: string[];
  learning_benefits?: Array<{ title: string; description: string }>;
  why_parents_love?: string[];
  safety?: string[];
  care?: string[];
  whats_included?: Array<{ name: string; quantity?: string }>;
  warranty?: string;
  faqs?: Array<{ question: string; answer: string }>;
  specifications?: Array<{ key: string; value: string }>;
  search_keywords?: { keywords?: string[]; synonyms?: string[]; hiddenKeywords?: string[] };
  seo?: {
    metaTitle?: string;
    metaDescription?: string;
    ogTitle?: string;
    ogDescription?: string;
    focusKeyword?: string;
  };
};

@Injectable()
export class ProductCompleteService {
  private readonly logger = new Logger(ProductCompleteService.name);

  constructor(
    private readonly repo: AiRepository,
    private readonly pimRepo: PimRepository,
    private readonly pim: PimService,
    private readonly gateway: AiGatewayService,
    private readonly content: AiContentService,
    private readonly imageAi: ImageAiService,
    private readonly providers: ProviderManagerService,
    private readonly config: AppConfigService,
  ) {}

  async generateComplete(
    productId: string,
    adminUserId: string,
    opts?: { onStage?: (stage: 'generating_content' | 'generating_seo' | 'generating_faqs' | 'saving') => Promise<void> },
  ) {
    // Switched off on 23 Nov 2026 (codebase audit). This job writes straight to
    // the live product with no review: it replaces every specification row,
    // nulls SEO fields the model left out, and its prompt asks for safety,
    // warranty and specification text with no rule against inventing it.
    // Reviewed drafts (the SEO review queue and the Claude content pack) are the
    // supported path; AI_PRODUCT_COMPLETE_LIVE_WRITES=true restores the old job.
    if (!this.config.ai.productCompleteLiveWrites) {
      throw new ForbiddenException(
        'AI "Generate All Content" is switched off because it publishes unreviewed text and specifications. Use Generate SEO, or the AI content drafts for review.',
      );
    }
    const onStage = opts?.onStage ?? (async () => undefined);
    if (!this.providers.hasLiveProvider()) {
      throw new BadRequestException(
        'No live AI provider configured. Set OPENAI_API_KEY or GEMINI_API_KEY.',
      );
    }

    await onStage('generating_content');

    const [product] = await this.repo.findProducts([productId]);
    if (!product) throw new NotFoundException('Product not found');

    const [ext, specs, attrValues] = await Promise.all([
      this.pimRepo.getExtension(productId),
      this.pimRepo.getSpecifications(productId),
      this.pimRepo.getAttributeValuesForProduct(productId),
    ]);

    const productType = ext?.productTypeId
      ? (await this.pimRepo.listProductTypes()).find((t) => t.id === ext.productTypeId)?.name ?? ''
      : '';

    const attributesJson = JSON.stringify(
      attrValues.map((a) => ({
        attributeId: a.attributeId,
        value: a.valueText ?? a.valueNumber ?? a.valueBoolean ?? a.valueJson,
      })),
    );
    const specsJson = JSON.stringify(specs.map((s) => ({ key: s.specKey, value: s.specValue })));
    const age = ageLabel(product.ageMin, product.ageMax);

    const variables = {
      productName: product.name,
      brandName: product.brandName ?? '',
      categoryName: product.categoryName ?? '',
      productType,
      attributesJson,
      specsJson,
      ageGroup: age,
      priceInr: product.basePrice != null ? String(product.basePrice) : '',
      shortDescription: product.shortDescription ?? '',
      description: (product.description ?? '').slice(0, 800),
      theme: '',
    };

    const inlinePrompt = `${productWriterPrompt.system}

${productWriterPrompt.userTemplate
  .replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(variables[key as keyof typeof variables] ?? ''))}`;

    let result;
    try {
      result = await this.gateway.complete({
        module: 'product',
        feature: 'complete_writer',
        promptSlug: productWriterPrompt.slug,
        variables,
        responseFormat: 'json',
        temperature: 0.3,
        maxTokens: 8192,
        skipCache: true,
        userId: adminUserId,
        metadata: { entityType: 'product', entityId: productId },
      });
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      const retry = /unknown prompt|no production version|invalid json|unterminated string/i.test(msg);
      if (!retry) {
        throw firstErr instanceof BadRequestException ? firstErr : new BadRequestException(msg);
      }
      this.logger.warn(`product.writer retry via inline prompt: ${msg.slice(0, 160)}`);
      result = await this.gateway.complete({
        module: 'product',
        feature: 'complete_writer',
        messages: [{ role: 'user', content: inlinePrompt }],
        responseFormat: 'json',
        temperature: 0.3,
        maxTokens: 8192,
        skipCache: true,
        userId: adminUserId,
        metadata: { entityType: 'product', entityId: productId },
      });
    }

    if (result.provider === 'stub') {
      throw new BadRequestException('AI stub provider blocked for complete product generation.');
    }

    const parsed = (result.parsed ?? {}) as CompleteDraft;
    const written: string[] = [];
    const aiFlag = { generatedByAi: true };

    // Title / subtitle / description → AI content drafts (human approval path)
    const textDrafts = [];
    const promptVersion = String(result.promptVersion ?? productWriterPrompt.version);
    for (const [contentType, value] of [
      ['name', parsed.title],
      ['short_description', parsed.subtitle],
      ['description', parsed.description],
    ] as const) {
      const v = (value ?? '').trim();
      if (!v) continue;
      textDrafts.push(
        ...(await this.content.createDraft({
          entityType: 'product',
          entityId: productId,
          contentType,
          content: v,
          status: 'draft',
          model: result.model,
          promptVersion,
          tokenCount: result.totalTokens,
        })),
      );
      written.push(contentType);
    }

    // Structured PIM content sections (draft rows — never publish)
    await onStage('generating_faqs');
    const contentSections: Array<[string, unknown]> = [
      ['summary', parsed.summary ? [parsed.summary] : null],
      ['key_features', parsed.key_features?.length ? parsed.key_features : null],
      ['learning_benefits', parsed.learning_benefits?.length ? parsed.learning_benefits : null],
      ['why_parents_love', parsed.why_parents_love?.length ? parsed.why_parents_love : null],
      ['safety', parsed.safety?.length ? parsed.safety : null],
      ['care', parsed.care?.length ? parsed.care : null],
      // Canonical wizard key — map AI whats_included → box_contents
      ['box_contents', parsed.whats_included?.length ? parsed.whats_included : null],
      ['faqs', parsed.faqs?.length ? parsed.faqs : null],
    ];

    await onStage('saving');
    for (const [section, items] of contentSections) {
      if (!items) continue;
      await this.pim.upsertContent(productId, { section, items, ...aiFlag });
      written.push(`content:${section}`);
    }

    if (parsed.specifications?.length) {
      await this.pim.replaceSpecifications(productId, {
        rows: parsed.specifications.map((s, i) => ({
          key: s.key,
          value: s.value,
          sortOrder: i,
        })),
      });
      written.push('specifications');
    }

    const seo = parsed.seo;
    if (seo && (seo.metaTitle || seo.metaDescription || seo.focusKeyword || seo.ogTitle || seo.ogDescription)) {
      await onStage('generating_seo');
      await this.pim.upsertSeo(productId, {
        metaTitle: seo.metaTitle ?? null,
        metaDescription: seo.metaDescription ?? null,
        focusKeyword: seo.focusKeyword ?? null,
        ogTitle: seo.ogTitle ?? null,
        ogDescription: seo.ogDescription ?? null,
        twitterCard: 'summary_large_image',
        ...aiFlag,
      });
      written.push('seo');
      await onStage('saving');
    }

    const images = await this.repo.listProductImages(productId);
    for (let i = 0; i < images.length; i++) {
      const img = images[i]!;
      try {
        const altResult = await this.imageAi.generateProductAlt(
          {
            imageId: img.id,
            productName: product.name,
            productSlug: product.slug ?? undefined,
            imageIndex: i + 1,
            imageRole: i === 0 ? 'thumbnail' : 'gallery',
            imageUrl: img.url ?? undefined,
          },
          adminUserId,
        );
        if (altResult.alt) {
          // Existing alt text is treated as reviewed: keep it live and leave the
          // suggestion as a draft. Only fill images that have no alt yet.
          if (!(img.alt ?? '').trim()) {
            await this.repo.updateProductImageAlt(img.id, altResult.alt);
            written.push(`alt:${img.id}`);
          } else {
            written.push(`alt_draft:${img.id}`);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`product.generateComplete.alt_failed imageId=${img.id}: ${msg.slice(0, 120)}`);
      }
    }

    const kw = parsed.search_keywords;
    if (kw && (kw.keywords?.length || kw.synonyms?.length || kw.hiddenKeywords?.length)) {
      await this.pim.upsertSearchMeta(productId, {
        keywords: kw.keywords ?? [],
        synonyms: kw.synonyms ?? [],
        hiddenKeywords: kw.hiddenKeywords ?? [],
      });
      written.push('search_meta');
    }

    this.logger.log(
      JSON.stringify({
        msg: 'product.generateComplete.ok',
        productId,
        written,
        provider: result.provider,
        model: result.model,
      }),
    );

    return {
      productId,
      written,
      drafts: textDrafts.flat(),
      payload: parsed,
      correlationId: result.correlationId,
      provider: result.provider,
      model: result.model,
      status: 'draft',
    };
  }
}
