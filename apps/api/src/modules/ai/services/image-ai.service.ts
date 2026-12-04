import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { AiContentService } from './ai-content.service';
import { fetchImageForVision } from './image-fetch';
import { AltGalleryRepository } from '../claude/alt-gallery/alt-gallery.repository';
import { AltGalleryService } from '../claude/alt-gallery/alt-gallery.service';

@Injectable()
export class ImageAiService {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly content: AiContentService,
    @Optional() private readonly altRepo?: AltGalleryRepository,
    @Optional() private readonly altGallery?: AltGalleryService,
  ) {}

  /** Media Library alt text from the real image (Claude), with where the asset is used as context. */
  suggestAssetAlt(assetId: string, adminUserId: string) {
    if (!this.altGallery?.enabled) return null;
    return this.altGallery.suggestForAsset(assetId, adminUserId);
  }

  /**
   * One image's alt text, as a draft. The image is looked up on the server
   * from its id (a browser-sent `imageUrl` is ignored), and it goes through
   * the Claude gallery engine so the draft sees the rest of the gallery and
   * lands on the row the storefront reads. Falls back to the old single-image
   * gateway path only when the engine is switched off.
   */
  async generateProductAlt(
    input: {
      imageId: string;
      productName?: string;
      productSlug?: string;
      imageIndex?: number;
      imageRole?: string;
      /** Ignored: never fetch a URL the browser chose. */
      imageUrl?: string;
    },
    adminUserId: string,
  ) {
    const located = this.altRepo ? await this.altRepo.locateImage(input.imageId) : null;
    if (!located) throw new NotFoundException('Image not found');
    if (this.altGallery?.enabled) {
      const res = await this.altGallery.generateForProduct(located.productId, { mode: 'all', onlyTargetIds: [located.targetId], userId: adminUserId });
      const d = res.drafts[0];
      if (!d) throw new BadRequestException(res.error ?? 'No alt text was produced for this image');
      if (d.status !== 'draft') throw new BadRequestException(`Needs a person: ${d.reason ?? 'the model answer failed the checks'}`);
      return { draft: { id: d.draftId }, alt: d.alt, productId: located.productId, costUsd: res.costUsd, provider: res.provider ?? null, model: res.model ?? null };
    }
    return this.generateProductAltViaGateway({ ...input, located }, adminUserId);
  }

  private async generateProductAltViaGateway(
    input: { imageId: string; productName?: string; imageIndex?: number; imageRole?: string; located: { productId: string; kind: 'asset' | 'legacy'; targetId: string } },
    adminUserId: string,
  ) {
    const productName = input.productName ?? 'Product';
    const imageIndex = input.imageIndex ?? 1;
    const imageRole = input.imageRole ?? 'gallery';
    const gallery = (await this.altRepo!.galleries([input.located.productId])).get(input.located.productId);
    const target = gallery?.images.find((i) => i.id === input.located.targetId);
    if (!target?.url) throw new BadRequestException('Image has no URL to analyse');
    // The model must actually see the image: the old text-only prompt could
    // only guess from the product name, so every image got near-identical alt.
    const image = await fetchImageForVision(target.variants.large ?? target.variants.webp ?? target.url);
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

    // Keyed to the row the storefront reads, so approving it actually shows on the site.
    const [draft] = await this.content.createDraft({
      entityType: input.located.kind === 'asset' ? 'media_asset' : 'product_image',
      entityId: input.located.targetId,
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
