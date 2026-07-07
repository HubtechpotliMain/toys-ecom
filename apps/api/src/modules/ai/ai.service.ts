import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import OpenAI from 'openai';
import { AppConfigService } from '../../config/config.service';
import { AiRepository } from './ai.repository';

type GenerateSeoInput =
  | { entityType: 'product'; entityId: string; fields: Array<'meta_title' | 'meta_description'> }
  | { entityType: 'product'; entityId: string; fields: Array<'name' | 'short_description' | 'description' | 'product_tags'> }
  | { entityType: 'product_image'; entityId: string; fields: Array<'alt_text'>; context?: { productName?: string; productSlug?: string } };

@Injectable()
export class AiService {
  private readonly client: OpenAI | null;
  private readonly model: string;

  constructor(
    private readonly config: AppConfigService,
    private readonly repo: AiRepository,
  ) {
    const key = this.config.openai.apiKey;
    this.client = key ? new OpenAI({ apiKey: key }) : null;
    this.model = this.config.openai.model;
  }

  private ensureEnabled() {
    if (!this.client) throw new BadRequestException('OPENAI_API_KEY is not configured');
    return this.client;
  }

  async generateSeo(input: GenerateSeoInput, adminUserId: string) {
    const client = this.ensureEnabled();

    if (input.entityType === 'product' && (input.fields as string[]).some((f) => f === 'meta_title' || f === 'meta_description')) {
      const [product] = await this.repo.findProducts([input.entityId]);
      if (!product) throw new NotFoundException('Product not found');

      const prompt = [
        'You are an SEO assistant for a premium toy e-commerce store in India.',
        'Generate concise, high-converting metadata for the given product.',
        'Rules:',
        '- Meta title: <= 60 characters.',
        '- Meta description: <= 160 characters.',
        '- No emojis. No excessive punctuation. No ALL CAPS.',
        '- Use simple Indian English; avoid buzzwords.',
        '',
        `Product name: ${product.name}`,
        `Slug: ${product.slug}`,
        `Short description: ${product.shortDescription ?? ''}`,
        `Description: ${(product.description ?? '').slice(0, 600)}`,
        '',
        `Return JSON with keys: meta_title, meta_description. Only include requested fields: ${input.fields.join(', ')}.`,
      ].join('\n');

      const res = await client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: 'Return valid JSON only.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
      });

      const text = res.choices[0]?.message?.content ?? '';
      let parsed: Record<string, string> = {};
      try {
        parsed = JSON.parse(text) as Record<string, string>;
      } catch {
        throw new BadRequestException('AI returned invalid JSON');
      }

      const metaTitle = (input.fields as string[]).includes('meta_title') ? (parsed.meta_title ?? '').trim() : undefined;
      const metaDescription = (input.fields as string[]).includes('meta_description') ? (parsed.meta_description ?? '').trim() : undefined;

      const [history] = await this.repo.createSeoHistory({
        entityType: 'product',
        entityId: input.entityId,
        metaTitle: metaTitle || null,
        metaDescription: metaDescription || null,
        model: this.model,
        status: 'draft',
      });

      const drafts = [];
      if (metaTitle) {
        drafts.push(await this.repo.createGeneratedContent({
          entityType: 'product',
          entityId: input.entityId,
          contentType: 'meta_title',
          content: metaTitle,
          status: 'draft',
          model: this.model,
          promptVersion: 'v1',
          tokenCount: res.usage?.total_tokens ?? null,
        }));
      }
      if (metaDescription) {
        drafts.push(await this.repo.createGeneratedContent({
          entityType: 'product',
          entityId: input.entityId,
          contentType: 'meta_description',
          content: metaDescription,
          status: 'draft',
          model: this.model,
          promptVersion: 'v1',
          tokenCount: res.usage?.total_tokens ?? null,
        }));
      }

      return { history, drafts: drafts.flat() };
    }

    if (input.entityType === 'product' && (input.fields as string[]).some((f) => f === 'name' || f === 'short_description' || f === 'description' || f === 'product_tags')) {
      const [product] = await this.repo.findProducts([input.entityId]);
      if (!product) throw new NotFoundException('Product not found');

      const prompt = [
        'You are a product content writer for a premium toy e-commerce store in India.',
        'Generate accurate, parent-friendly product content.',
        'Rules:',
        '- No emojis.',
        '- Avoid hype; be clear and specific.',
        '- Short description <= 500 chars.',
        '- Product tags: 5 to 12 tags, lowercase, comma-separated, no duplicates.',
        '',
        `Product name: ${product.name}`,
        `Slug: ${product.slug}`,
        `Short description: ${product.shortDescription ?? ''}`,
        `Description: ${(product.description ?? '').slice(0, 800)}`,
        '',
        `Return JSON only with keys: name, short_description, description, product_tags. Only include requested fields: ${input.fields.join(', ')}.`,
      ].join('\n');

      const res = await client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: 'Return valid JSON only.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
      });

      const text = res.choices[0]?.message?.content ?? '';
      let parsed: Record<string, string> = {};
      try {
        parsed = JSON.parse(text) as Record<string, string>;
      } catch {
        throw new BadRequestException('AI returned invalid JSON');
      }

      const drafts = [];
      const tokenCount = res.usage?.total_tokens ?? null;

      if ((input.fields as string[]).includes('name')) {
        const v = (parsed.name ?? '').trim();
        if (v) drafts.push(await this.repo.createGeneratedContent({ entityType: 'product', entityId: input.entityId, contentType: 'name', content: v, status: 'draft', model: this.model, promptVersion: 'v1', tokenCount } as never));
      }
      if ((input.fields as string[]).includes('short_description')) {
        const v = (parsed.short_description ?? '').trim();
        if (v) drafts.push(await this.repo.createGeneratedContent({ entityType: 'product', entityId: input.entityId, contentType: 'short_description', content: v, status: 'draft', model: this.model, promptVersion: 'v1', tokenCount } as never));
      }
      if ((input.fields as string[]).includes('description')) {
        const v = (parsed.description ?? '').trim();
        if (v) drafts.push(await this.repo.createGeneratedContent({ entityType: 'product', entityId: input.entityId, contentType: 'description', content: v, status: 'draft', model: this.model, promptVersion: 'v1', tokenCount } as never));
      }
      if ((input.fields as string[]).includes('product_tags')) {
        const v = (parsed.product_tags ?? '').trim();
        if (v) drafts.push(await this.repo.createGeneratedContent({ entityType: 'product', entityId: input.entityId, contentType: 'product_tags', content: v, status: 'draft', model: this.model, promptVersion: 'v1', tokenCount } as never));
      }

      return { drafts: drafts.flat() };
    }

    if (input.entityType === 'product_image') {
      const productName = input.context?.productName ?? 'Product';
      const prompt = [
        'Generate concise, descriptive alt text for a product image for an e-commerce store.',
        'Rules:',
        '- <= 125 characters.',
        '- Describe what is visible; avoid keyword stuffing.',
        '- No emojis; no quotes; no ending period.',
        '',
        `Product: ${productName}`,
        `Slug: ${input.context?.productSlug ?? ''}`,
        'Return JSON with key: alt_text',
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
      let parsed: Record<string, string> = {};
      try {
        parsed = JSON.parse(text) as Record<string, string>;
      } catch {
        throw new BadRequestException('AI returned invalid JSON');
      }

      const alt = (parsed.alt_text ?? '').trim();
      if (!alt) throw new BadRequestException('Empty alt text');

      const [draft] = await this.repo.createGeneratedContent({
        entityType: 'product_image',
        entityId: input.entityId,
        contentType: 'alt_text',
        content: alt,
        status: 'draft',
        model: this.model,
        promptVersion: 'v1',
        tokenCount: res.usage?.total_tokens ?? null,
      });

      return { draft };
    }

    throw new BadRequestException('Unsupported entityType');
  }

  listPending(limit = 50) {
    return this.repo.listPending(limit);
  }

  async approve(id: string, adminUserId: string) {
    const [row] = await this.repo.approveGeneratedContent(id, adminUserId);
    if (!row) throw new NotFoundException('Draft not found');

    if (row.entityType === 'product') {
      if (row.contentType === 'meta_title') {
        await this.repo.updateProductSeo(row.entityId, { metaTitle: row.content });
      } else if (row.contentType === 'meta_description') {
        await this.repo.updateProductSeo(row.entityId, { metaDescription: row.content });
      } else if (row.contentType === 'name') {
        await this.repo.updateProductContent(row.entityId, { name: row.content });
      } else if (row.contentType === 'short_description') {
        await this.repo.updateProductContent(row.entityId, { shortDescription: row.content });
      } else if (row.contentType === 'description') {
        await this.repo.updateProductContent(row.entityId, { description: row.content });
      } else if (row.contentType === 'product_tags') {
        await this.repo.replaceProductTags(row.entityId, row.content);
      }
    } else if (row.entityType === 'product_image' && row.contentType === 'alt_text') {
      await this.repo.updateProductImageAlt(row.entityId, row.content);
    }

    return row;
  }

  async reject(id: string) {
    const [row] = await this.repo.rejectGeneratedContent(id);
    if (!row) throw new NotFoundException('Draft not found');
    return row;
  }
}

