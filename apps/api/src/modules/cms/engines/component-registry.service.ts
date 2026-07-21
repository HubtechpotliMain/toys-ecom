import { Injectable } from '@nestjs/common';
import type { ComponentDefinition } from '../cms.constants';

/** Component registry v0 — maps to existing React components in web/@repo/ui */
const REGISTRY: ComponentDefinition[] = [
  {
    key: 'hero_banner',
    label: 'Hero Banner',
    category: 'section',
    description: 'Full-bleed hero with headline, CTA, and media',
    propSchema: {
      title: { type: 'string', required: true },
      subtitle: { type: 'string' },
      imageUrl: { type: 'string' },
      ctaText: { type: 'string' },
      ctaLink: { type: 'string' },
    },
    phase: '14.1',
  },
  {
    key: 'announcement_bar',
    label: 'Announcement Bar',
    category: 'widget',
    description: 'Scrolling or static top-of-page announcements',
    propSchema: {
      messages: { type: 'string[]', required: true },
    },
    phase: '14.1',
  },
  {
    key: 'shop_by_category',
    label: 'Shop by Category',
    category: 'section',
    description: 'Category grid driven by CMS config (existing)',
    propSchema: {
      heading: { type: 'string' },
      subtitle: { type: 'string' },
      maxCategories: { type: 'number', default: 10 },
    },
    phase: '14.1',
  },
  {
    key: 'product_rail',
    label: 'Product Rail',
    category: 'section',
    description: 'Horizontal product carousel (featured / best / new / trending)',
    propSchema: {
      title: { type: 'string', required: true },
      source: { type: 'string', default: 'featured' },
      limit: { type: 'number', default: 8 },
    },
    phase: '14.1',
  },
  {
    key: 'rich_text',
    label: 'Rich Text',
    category: 'content',
    description: 'HTML / markdown prose block',
    propSchema: {
      html: { type: 'string', required: true },
    },
    phase: '14.1',
  },
  {
    key: 'faq',
    label: 'FAQ Accordion',
    category: 'content',
    description: 'Expandable FAQ list',
    propSchema: {
      items: { type: 'array', required: true },
      heading: { type: 'string' },
    },
    phase: '14.1',
  },
  {
    key: 'image_banner',
    label: 'Image Banner',
    category: 'section',
    description: 'Promotional image with optional link',
    propSchema: {
      imageUrl: { type: 'string', required: true },
      linkUrl: { type: 'string' },
      alt: { type: 'string' },
    },
    phase: '14.1',
  },
  {
    key: 'newsletter',
    label: 'Newsletter Signup',
    category: 'section',
    description: 'Email capture section',
    propSchema: {
      heading: { type: 'string' },
      subtitle: { type: 'string' },
    },
    phase: '14.2',
  },
  {
    key: 'testimonials',
    label: 'Testimonials',
    category: 'section',
    description: 'Customer review carousel',
    propSchema: {
      title: { type: 'string' },
      limit: { type: 'number', default: 6 },
    },
    phase: '14.2',
  },
  {
    key: 'brand_strip',
    label: 'Brand Showcase',
    category: 'section',
    description: 'Logo strip of featured brands',
    propSchema: {
      title: { type: 'string' },
      brandIds: { type: 'string[]' },
    },
    phase: '14.2',
  },
  {
    key: 'featured_collections',
    label: 'Featured Collections',
    category: 'section',
    description: 'Collection cards grid',
    propSchema: {
      title: { type: 'string' },
      collectionIds: { type: 'string[]' },
    },
    phase: '14.2',
  },
  {
    key: 'countdown',
    label: 'Countdown Timer',
    category: 'widget',
    description: 'Campaign countdown clock',
    propSchema: {
      endsAt: { type: 'string', required: true },
      title: { type: 'string' },
    },
    phase: '14.4',
  },
  {
    key: 'ai_recommendations',
    label: 'AI Recommendations',
    category: 'section',
    description: 'Personalized product recommendations via AI platform',
    propSchema: {
      title: { type: 'string', default: 'Recommended for you' },
      limit: { type: 'number', default: 8 },
      context: { type: 'string', default: 'homepage' },
    },
    phase: '14.5',
  },
  {
    key: 'layout_grid',
    label: 'Grid Layout',
    category: 'layout',
    description: 'Nested container for arranging child blocks in columns',
    propSchema: {
      columns: { type: 'number', default: 2 },
      gap: { type: 'string', default: 'gap-6' },
    },
    phase: '14.2',
  },
  {
    key: 'layout_stack',
    label: 'Stack Layout',
    category: 'layout',
    description: 'Vertical stack of nested child blocks',
    propSchema: {
      gap: { type: 'string', default: 'gap-4' },
    },
    phase: '14.2',
  },
  {
    key: 'video_banner',
    label: 'Video Banner',
    category: 'section',
    description: 'Hero-style video background with overlay text',
    propSchema: {
      title: { type: 'string' },
      videoUrl: { type: 'string', required: true },
      ctaText: { type: 'string' },
      ctaLink: { type: 'string' },
    },
    phase: '14.2',
  },
  {
    key: 'custom_html',
    label: 'Custom HTML',
    category: 'content',
    description: 'Raw HTML embed for advanced layouts',
    propSchema: {
      html: { type: 'string', required: true },
    },
    phase: '14.2',
  },
];

@Injectable()
export class ComponentRegistryService {
  list(opts?: { phase?: string; category?: string }) {
    let items = [...REGISTRY];
    if (opts?.phase) {
      const allowed = new Set(
        REGISTRY.filter((c) => c.phase <= opts.phase!).map((c) => c.key),
      );
      // Phase strings like 14.1 < 14.2 lexicographically works for this scheme
      items = items.filter((c) => allowed.has(c.key) || c.phase === opts.phase);
    }
    if (opts?.category) items = items.filter((c) => c.category === opts.category);
    return items;
  }

  get(key: string) {
    return REGISTRY.find((c) => c.key === key) ?? null;
  }

  isValid(key: string) {
    return REGISTRY.some((c) => c.key === key);
  }

  validateBlocks(blocks: Array<{ componentKey: string }>) {
    const invalid = blocks.filter((b) => !this.isValid(b.componentKey));
    return {
      valid: invalid.length === 0,
      invalidKeys: invalid.map((b) => b.componentKey),
    };
  }
}
