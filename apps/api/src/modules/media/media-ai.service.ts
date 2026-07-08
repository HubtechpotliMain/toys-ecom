import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import OpenAI from 'openai';
import { AppConfigService } from '../../config/config.service';
import { MediaRepository } from './media.repository';
import { slugify } from '@repo/utils';
import type { MediaAiSuggestion } from '@repo/types';

@Injectable()
export class MediaAiService {
  private readonly client: OpenAI | null;
  private readonly model: string;

  constructor(
    private readonly config: AppConfigService,
    private readonly repo: MediaRepository,
  ) {
    const key = this.config.openai.apiKey;
    this.client = key ? new OpenAI({ apiKey: key }) : null;
    this.model = this.config.openai.model;
  }

  private ensureEnabled() {
    if (!this.client) throw new BadRequestException('OPENAI_API_KEY is not configured');
    return this.client;
  }

  async generateSuggestions(assetId: string, fields: Array<'alt_text' | 'caption' | 'seo_filename' | 'tags' | 'accessibility_description'>): Promise<MediaAiSuggestion> {
    const [asset] = await this.repo.findById(assetId);
    if (!asset) throw new NotFoundException('Asset not found');
    if (!asset.mimeType.startsWith('image/')) {
      throw new BadRequestException('AI suggestions are only available for images');
    }

    const client = this.ensureEnabled();
    const prompt = [
      'You are a digital asset management assistant for Khilona Junction, a premium toy e-commerce store in India.',
      'Analyze the image context based on filename and metadata. Generate helpful media metadata.',
      'Rules:',
      '- alt_text: <= 125 chars, descriptive, no keyword stuffing, no ending period',
      '- caption: <= 200 chars, engaging but factual',
      '- seo_filename: lowercase, hyphen-separated, no extension, <= 80 chars',
      '- tags: 5-10 relevant tags, lowercase',
      '- accessibility_description: <= 250 chars, detailed for screen readers',
      '',
      `Filename: ${asset.filename}`,
      `Original filename: ${asset.originalFilename ?? asset.filename}`,
      `MIME type: ${asset.mimeType}`,
      `Dimensions: ${asset.width ?? 'unknown'}x${asset.height ?? 'unknown'}`,
      '',
      `Return JSON with only these keys: ${fields.join(', ')}`,
      'For tags return an array of strings.',
    ].join('\n');

    const res = await client.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: 'Return valid JSON only.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
    });

    const text = res.choices[0]?.message?.content ?? '';
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new BadRequestException('AI returned invalid JSON');
    }

    const suggestion: MediaAiSuggestion = {};
    if (fields.includes('alt_text') && typeof parsed.alt_text === 'string') {
      suggestion.altText = parsed.alt_text.trim();
    }
    if (fields.includes('caption') && typeof parsed.caption === 'string') {
      suggestion.caption = parsed.caption.trim();
    }
    if (fields.includes('seo_filename') && typeof parsed.seo_filename === 'string') {
      suggestion.seoFilename = slugify(parsed.seo_filename.trim());
    }
    if (fields.includes('tags') && Array.isArray(parsed.tags)) {
      suggestion.tags = parsed.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
    }
    if (fields.includes('accessibility_description') && typeof parsed.accessibility_description === 'string') {
      suggestion.accessibilityDescription = parsed.accessibility_description.trim();
    }

    return suggestion;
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
        const slug = slugify(tagName);
        const [tag] = await this.repo.findOrCreateTag(tagName, slug, 'ai', 'general');
        if (tag) await this.repo.attachTag(assetId, tag.id);
      }
    }

    return updated;
  }
}
