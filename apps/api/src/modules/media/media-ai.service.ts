import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import type { MediaAiSuggestion } from '@repo/types';
import { MediaRepository } from './media.repository';
import { ImageAiService } from '../ai/services/image-ai.service';

@Injectable()
export class MediaAiService {
  constructor(
    private readonly repo: MediaRepository,
    private readonly imageAi: ImageAiService,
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

    const { suggestion } = await this.imageAi.generateMediaMetadata(
      {
        filename: asset.filename,
        originalFilename: asset.originalFilename ?? asset.filename,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
        fields,
      },
      adminUserId ?? 'system',
    );

    const raw = suggestion as Record<string, unknown>;
    const out: MediaAiSuggestion = {};
    if (typeof raw.altText === 'string') out.altText = raw.altText;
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

    const patch: Record<string, unknown> = { updatedBy: adminUserId };
    if (suggestion.altText) patch.altText = suggestion.altText;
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
