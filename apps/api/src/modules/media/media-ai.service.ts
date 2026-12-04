import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { slugify } from '@repo/utils';
import type { MediaAiSuggestion } from '@repo/types';
import { MediaRepository } from './media.repository';
import { ImageAiService } from '../ai/services/image-ai.service';
import { AltApplyService } from '../ai/claude/alt-gallery/alt-apply.service';

@Injectable()
export class MediaAiService {
  constructor(
    private readonly repo: MediaRepository,
    private readonly imageAi: ImageAiService,
    @Optional() private readonly altApply?: AltApplyService,
  ) {}

  async generateSuggestions(
    assetId: string,
    fields: Array<'alt_text' | 'caption' | 'seo_filename' | 'tags' | 'accessibility_description'>,
    adminUserId?: string,
  ): Promise<MediaAiSuggestion> {
    const [asset] = await this.repo.findById(assetId);
    if (!asset) throw new NotFoundException('Asset not found');
    if (!asset.mimeType.startsWith('image/')) {
      throw new BadRequestException('AI suggestions are only available for images');
    }

    // Alt text comes from the real image (Claude vision, with where the asset
    // is used as context). The old path saw only the filename, so it guessed
    // from names like IMG_2045.jpg; it is kept only for the other fields, or
    // when no AI provider is configured for alt text.
    const out: MediaAiSuggestion = {};
    let otherFields = fields;
    if (fields.includes('alt_text')) {
      const vision = await this.imageAi.suggestAssetAlt(assetId, adminUserId ?? 'system');
      if (vision) {
        out.altText = vision.altText;
        out.altDecorative = vision.decorative;
        out.altIssues = vision.issues;
        out.altNote = [vision.note, vision.problems.length ? `Check: ${vision.problems.join(', ')}` : ''].filter(Boolean).join(' · ');
        out.altSource = vision.provider === 'openai' ? 'openai_vision' : 'claude_vision';
        otherFields = fields.filter((f) => f !== 'alt_text');
      }
    }
    if (!otherFields.length) return out;

    const { suggestion } = await this.imageAi.generateMediaMetadata(
      {
        filename: asset.filename,
        originalFilename: asset.originalFilename ?? asset.filename,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
        fields: otherFields,
      },
      adminUserId ?? 'system',
    );

    const raw = suggestion as Record<string, unknown>;
    if (typeof raw.altText === 'string') {
      out.altText = raw.altText;
      out.altSource = 'filename_only';
    }
    if (typeof raw.caption === 'string') out.caption = raw.caption;
    if (typeof raw.seoFilename === 'string') out.seoFilename = slugify(raw.seoFilename);
    if (Array.isArray(raw.tags)) {
      out.tags = raw.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
    }
    if (typeof raw.accessibilityDescription === 'string') {
      out.accessibilityDescription = raw.accessibilityDescription;
    }

    return out;
  }

  async applySuggestions(assetId: string, suggestion: MediaAiSuggestion, adminUserId: string) {
    const [asset] = await this.repo.findById(assetId);
    if (!asset) throw new NotFoundException('Asset not found');

    // "Apply" is the approval: alt text goes through the one write path, so
    // every product page using this asset is revalidated and audited.
    if (this.altApply && (suggestion.altText || suggestion.altDecorative)) {
      await this.altApply.applyApprovedAlt({ kind: 'asset', id: assetId }, suggestion.altDecorative ? '' : (suggestion.altText ?? ''), adminUserId, {
        source: 'media_library',
        decorative: suggestion.altDecorative === true,
      });
    }
    const patch: Record<string, unknown> = { updatedBy: adminUserId };
    if (suggestion.altText && !this.altApply) patch.altText = suggestion.altText;
    if (suggestion.caption) patch.caption = suggestion.caption;
    if (suggestion.seoFilename) patch.filename = suggestion.seoFilename;

    const [updated] = await this.repo.update(assetId, patch as never);

    if (suggestion.tags?.length) {
      for (const tagName of suggestion.tags) {
        const tagSlug = slugify(tagName);
        const [tag] = await this.repo.findOrCreateTag(tagName, tagSlug, 'ai', 'general');
        if (tag) await this.repo.attachTag(assetId, tag.id);
      }
    }

    return updated;
  }
}
