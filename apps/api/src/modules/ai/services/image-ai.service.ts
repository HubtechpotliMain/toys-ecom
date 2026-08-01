import { BadRequestException, Injectable } from '@nestjs/common';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { AiContentService } from './ai-content.service';

@Injectable()
export class ImageAiService {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly content: AiContentService,
  ) {}

  async generateProductAlt(
    input: {
      imageId: string;
      productName?: string;
      productSlug?: string;
      imageIndex?: number;
      imageRole?: string;
      imageUrl?: string;
    },
    adminUserId: string,
  ) {
    const productName = input.productName ?? 'Product';
    const imageIndex = input.imageIndex ?? 1;
    const imageRole = input.imageRole ?? 'gallery';
    const result = await this.gateway.complete({
      module: 'image',
      feature: 'product_alt',
      promptSlug: 'product.image_alt',
      variables: {
        productName,
        slug: input.productSlug ?? '',
        imageId: input.imageId,
        imageIndex: String(imageIndex),
        imageRole,
        imageUrl: input.imageUrl ?? '',
        instruction:
          'Write a unique alt text for THIS specific image only. Do not reuse the product name alone. Mention angle/role (e.g. packaging, lifestyle, detail) when relevant.',
      },
      userId: adminUserId,
      metadata: { entityType: 'product_image', entityId: input.imageId, imageIndex, imageRole },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    let alt = (parsed.alt_text ?? '').trim();
    if (!alt) throw new BadRequestException('Empty alt text');

    // Guard against identical product-name-only stubs across a gallery
    if (alt.toLowerCase() === productName.toLowerCase() || alt.length < 12) {
      alt = `${productName} — ${imageRole} view ${imageIndex}`;
    }

    const [draft] = await this.content.createDraft({
      entityType: 'product_image',
      entityId: input.imageId,
      contentType: 'alt_text',
      content: alt,
      status: 'draft',
      model: result.model,
      promptVersion: String(result.promptVersion ?? '1'),
      tokenCount: result.totalTokens,
    });

    return { draft, alt, correlationId: result.correlationId };
  }

  async generateMediaMetadata(
    input: {
      filename: string;
      originalFilename?: string;
      mimeType: string;
      width?: number | null;
      height?: number | null;
      fields: Array<'alt_text' | 'caption' | 'seo_filename' | 'tags' | 'accessibility_description'>;
    },
    adminUserId: string,
  ) {
    const result = await this.gateway.complete({
      module: 'image',
      feature: 'asset_metadata',
      promptSlug: 'media.asset_metadata',
      variables: {
        filename: input.filename,
        originalFilename: input.originalFilename ?? input.filename,
        mimeType: input.mimeType,
        dimensions: `${input.width ?? 'unknown'}x${input.height ?? 'unknown'}`,
        fields: input.fields.join(', '),
      },
      userId: adminUserId,
    });

    const parsed = (result.parsed ?? {}) as Record<string, unknown>;
    const suggestion: Record<string, unknown> = {};
    if (input.fields.includes('alt_text') && typeof parsed.alt_text === 'string') {
      suggestion.altText = parsed.alt_text.trim();
    }
    if (input.fields.includes('caption') && typeof parsed.caption === 'string') {
      suggestion.caption = parsed.caption.trim();
    }
    if (input.fields.includes('seo_filename') && typeof parsed.seo_filename === 'string') {
      suggestion.seoFilename = parsed.seo_filename.trim();
    }
    if (input.fields.includes('tags') && Array.isArray(parsed.tags)) {
      suggestion.tags = parsed.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
    }
    if (
      input.fields.includes('accessibility_description') &&
      typeof parsed.accessibility_description === 'string'
    ) {
      suggestion.accessibilityDescription = parsed.accessibility_description.trim();
    }

    return { suggestion, correlationId: result.correlationId };
  }
}
