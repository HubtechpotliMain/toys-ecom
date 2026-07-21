import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AiRepository } from '../ai.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { AiContentService } from './ai-content.service';

@Injectable()
export class TranslationAiService {
  constructor(
    private readonly repo: AiRepository,
    private readonly gateway: AiGatewayService,
    private readonly content: AiContentService,
  ) {}

  async translate(
    input: {
      text: string;
      sourceLocale: string;
      targetLocale: string;
      contentType?: string;
      entityType?: string;
      entityId?: string;
      saveDraft?: boolean;
    },
    adminUserId: string,
  ) {
    if (!input.text.trim()) throw new BadRequestException('text is required');

    const result = await this.gateway.complete({
      module: 'translation',
      feature: 'locale',
      promptSlug: 'translation.locale',
      variables: {
        text: input.text.slice(0, 4000),
        sourceLocale: input.sourceLocale,
        targetLocale: input.targetLocale,
        contentType: input.contentType ?? 'general',
      },
      userId: adminUserId,
      metadata: {
        entityType: input.entityType,
        entityId: input.entityId,
        sourceLocale: input.sourceLocale,
        targetLocale: input.targetLocale,
      },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    const translated = (parsed.translated_text ?? parsed.translation ?? '').trim();
    if (!translated) throw new BadRequestException('Empty translation');

    let draft;
    if (input.saveDraft && input.entityType && input.entityId) {
      [draft] = await this.content.createDraft({
        entityType: input.entityType,
        entityId: input.entityId,
        contentType: 'translation',
        content: JSON.stringify({
          translated,
          sourceLocale: input.sourceLocale,
          targetLocale: input.targetLocale,
          sourceText: input.text,
        }),
        status: 'draft',
        model: result.model,
        promptVersion: String(result.promptVersion ?? '1'),
        tokenCount: result.totalTokens,
      });
    }

    return { translated, draft, correlationId: result.correlationId };
  }

  async translateProduct(
    productId: string,
    input: { field: 'name' | 'short_description' | 'description'; targetLocale: string },
    adminUserId: string,
  ) {
    const [product] = await this.repo.findProducts([productId]);
    if (!product) throw new NotFoundException('Product not found');

    const sourceText =
      input.field === 'name'
        ? product.name
        : input.field === 'short_description'
          ? product.shortDescription ?? ''
          : product.description ?? '';

    return this.translate(
      {
        text: sourceText,
        sourceLocale: 'en-IN',
        targetLocale: input.targetLocale,
        contentType: `product.${input.field}`,
        entityType: 'product',
        entityId: productId,
        saveDraft: true,
      },
      adminUserId,
    );
  }
}
