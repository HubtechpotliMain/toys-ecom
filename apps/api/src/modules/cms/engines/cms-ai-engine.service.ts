import { Injectable } from '@nestjs/common';
import { AiGatewayService } from '../../ai/gateway/ai-gateway.service';
import type { CmsPageBlock } from '../cms.constants';

@Injectable()
export class CmsAiEngineService {
  constructor(private readonly gateway: AiGatewayService) {}

  async generateLanding(
    input: { topic: string; audience?: string; tone?: string; pageType?: string },
    adminUserId: string,
  ) {
    const result = await this.gateway.complete({
      module: 'cms',
      feature: 'landing_generate',
      messages: [
        {
          role: 'system',
          content:
            'You are a CMS content assistant for an Indian premium toy store (Khilona Junction). Return JSON only.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            task: 'generate_landing_page',
            topic: input.topic,
            audience: input.audience ?? 'parents of young children in India',
            tone: input.tone ?? 'warm, premium, joyful',
            pageType: input.pageType ?? 'landing',
            schema: {
              title: 'string',
              slug: 'string',
              metaTitle: 'string',
              metaDescription: 'string',
              heroTitle: 'string',
              heroSubtitle: 'string',
              ctaText: 'string',
              bodyHtml: 'string (safe HTML paragraphs)',
            },
          }),
        },
      ],
      responseFormat: 'json',
      userId: adminUserId,
      skipCache: true,
    });

    const p = (result.parsed ?? {}) as Record<string, string>;
    const blocks: CmsPageBlock[] = [
      {
        id: `ai_hero_${Date.now()}`,
        componentKey: 'hero_banner',
        props: {
          title: p.heroTitle ?? p.title ?? input.topic,
          subtitle: p.heroSubtitle ?? '',
          ctaText: p.ctaText ?? 'Shop now',
          ctaLink: '/explore',
        },
        sortOrder: 0,
        visibility: { desktop: true, tablet: true, mobile: true },
      },
      {
        id: `ai_body_${Date.now()}`,
        componentKey: 'rich_text',
        props: { html: p.bodyHtml ?? `<p>${input.topic}</p>` },
        sortOrder: 1,
      },
    ];

    return {
      title: p.title ?? input.topic,
      slug: p.slug,
      metaTitle: p.metaTitle,
      metaDescription: p.metaDescription,
      content: p.bodyHtml ?? '',
      blocks,
      correlationId: result.correlationId,
    };
  }

  async generateBlogDraft(
    input: { topic: string; keywords?: string; tone?: string },
    adminUserId: string,
  ) {
    const result = await this.gateway.complete({
      module: 'cms',
      feature: 'blog_generate',
      messages: [
        {
          role: 'system',
          content: 'Write blog content for a premium Indian toy ecommerce brand. Return JSON only.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            task: 'generate_blog',
            topic: input.topic,
            keywords: input.keywords ?? '',
            tone: input.tone ?? 'helpful, expert, friendly',
            schema: {
              title: 'string',
              excerpt: 'string',
              contentHtml: 'string',
              metaTitle: 'string',
              metaDescription: 'string',
            },
          }),
        },
      ],
      responseFormat: 'json',
      userId: adminUserId,
      skipCache: true,
    });

    const p = (result.parsed ?? {}) as Record<string, string>;
    return {
      title: p.title ?? input.topic,
      excerpt: p.excerpt ?? '',
      content: p.contentHtml ?? '',
      metaTitle: p.metaTitle,
      metaDescription: p.metaDescription,
      correlationId: result.correlationId,
    };
  }

  async generateFaqs(
    input: { topic: string; count?: number },
    adminUserId: string,
  ) {
    const count = input.count ?? 5;
    const result = await this.gateway.complete({
      module: 'cms',
      feature: 'faq_generate',
      messages: [
        {
          role: 'system',
          content: 'Generate FAQs for a toy ecommerce store. Return JSON only.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            task: 'generate_faqs',
            topic: input.topic,
            count,
            schema: { items: [{ question: 'string', answer: 'string' }] },
          }),
        },
      ],
      responseFormat: 'json',
      userId: adminUserId,
      skipCache: true,
    });

    const parsed = (result.parsed ?? {}) as { items?: Array<{ question: string; answer: string }> };
    const items = Array.isArray(parsed.items) ? parsed.items.slice(0, count) : [];
    return { items, correlationId: result.correlationId };
  }
}
