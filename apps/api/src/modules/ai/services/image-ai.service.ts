import { BadRequestException, Injectable } from '@nestjs/common';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { AiContentService } from './ai-content.service';
import { fetchImageForVision } from './image-fetch';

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
    if (!input.imageUrl) throw new BadRequestException('Image has no URL to analyse');
    // The model must actually see the image: the old text-only prompt could
    // only guess from the product name, so every image got near-identical alt.
    const image = await fetchImageForVision(input.imageUrl);
    const prompt = `Write alt text for ONE product photo for an Indian toy store.
Product (verified catalogue name): ${productName}
This is image ${imageIndex} (${imageRole}) of the gallery.

Rules:
- Describe only what is visibly shown in THIS image (angle, packaging, colours, parts, people/play scene).
- Use the catalogue name for identification; do NOT add brand, age range, material, safety or certification claims that are not visible text in the image.
- 40-125 characters, no emojis, no quotes, no trailing period, no keyword stuffing.
- If the image is purely decorative or shows nothing relevant, return {"alt_text": "", "decorative": true}.
Return JSON: {"alt_text": string, "decorative": boolean}`;
    const result = await this.gateway.complete({
      module: 'image',
      feature: 'product_alt',
      messages: [{ role: 'user', content: prompt }],
      images: [image],
      responseFormat: 'json',
      temperature: 0.2,
      maxTokens: 512,
      skipCache: true,
      userId: adminUserId,
      metadata: { entityType: 'product_image', entityId: input.imageId, imageIndex, imageRole },
    });

    const parsed = (result.parsed ?? {}) as { alt_text?: string; decorative?: boolean };
    const alt = (parsed.alt_text ?? '').trim();
    if (parsed.decorative || !alt) {
      throw new BadRequestException('Image judged decorative or no alt text produced; left unchanged');
    }
    // Reject (rather than fabricate) generic output.
    if (alt.toLowerCase() === productName.toLowerCase() || alt.length < 12) {
      throw new BadRequestException('Generated alt text was too generic; left unchanged');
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
