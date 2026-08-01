import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { products, productContent } from '@repo/database';
import type { PdpContent } from '@repo/types';
import { DRIZZLE } from '../../common/constants';

/**
 * Dual-write bridge (Patch 0 → Phase 2 cutover).
 * PIM tables are the write source of truth; legacy product columns stay in sync
 * until storefront reads exclusively from ProductView.
 */
@Injectable()
export class PimDualWriteService {
  private readonly logger = new Logger(PimDualWriteService.name);

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  /** Mirror product_seo → products.meta_* (storefront SEO engine still reads these). */
  async syncSeoToProduct(
    productId: string,
    seo: {
      metaTitle?: string | null;
      metaDescription?: string | null;
      canonicalUrl?: string | null;
      ogImageUrl?: string | null;
    },
  ) {
    try {
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (seo.metaTitle !== undefined) patch.metaTitle = seo.metaTitle;
      if (seo.metaDescription !== undefined) patch.metaDescription = seo.metaDescription;
      if (seo.canonicalUrl !== undefined) patch.canonicalUrl = seo.canonicalUrl;
      if (seo.ogImageUrl !== undefined) patch.ogImageUrl = seo.ogImageUrl;
      await this.db.update(products).set(patch).where(eq(products.id, productId));
    } catch (err) {
      this.logger.warn(`SEO dual-write failed for ${productId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Rebuild products.pdp_content from all product_content sections.
   * Maps PIM sections → legacy PdpContent keys used by current PDP.
   */
  async syncContentToProduct(productId: string) {
    try {
      const rows = await this.db.select().from(productContent).where(eq(productContent.productId, productId));
      const blob: PdpContent = {};
      for (const row of rows) {
        const items = row.items as unknown;
        switch (row.section) {
          case 'key_features':
          case 'highlights':
            blob.highlights = normalizeHighlights(items);
            break;
          case 'learning_benefits':
          case 'development_benefits':
            blob.developmentBenefits = normalizeHighlights(items);
            break;
          case 'why_parents_love':
          case 'parent_highlights':
            blob.parentHighlights = normalizeStringList(items);
            break;
          case 'perfect_for':
            blob.perfectFor = normalizeStringList(items);
            break;
          case 'whats_included':
          case 'box_contents':
            blob.boxContents = normalizeBox(items);
            break;
          case 'faqs':
            blob.faqs = normalizeFaqs(items);
            break;
          default:
            break;
        }
      }
      await this.db
        .update(products)
        .set({ pdpContent: blob as never, updatedAt: new Date() })
        .where(eq(products.id, productId));
    } catch (err) {
      this.logger.warn(`Content dual-write failed for ${productId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

function normalizeStringList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items.map((x) => (typeof x === 'string' ? x : String((x as { text?: string })?.text ?? x))).filter(Boolean);
}

function normalizeHighlights(items: unknown): Array<{ title: string; description: string; icon?: string }> {
  if (!Array.isArray(items)) return [];
  return items.map((x) => {
    if (typeof x === 'string') return { title: x, description: '' };
    const o = x as { title?: string; description?: string; icon?: string; text?: string };
    return { title: o.title ?? o.text ?? '', description: o.description ?? '', icon: o.icon };
  });
}

function normalizeBox(items: unknown): Array<{ name: string; quantity?: number; imageUrl?: string }> {
  if (!Array.isArray(items)) return [];
  return items.map((x) => {
    if (typeof x === 'string') return { name: x };
    const o = x as { name?: string; quantity?: number; imageUrl?: string; text?: string };
    return { name: o.name ?? o.text ?? '', quantity: o.quantity, imageUrl: o.imageUrl };
  });
}

function normalizeFaqs(items: unknown): Array<{ question: string; answer: string }> {
  if (!Array.isArray(items)) return [];
  return items.map((x) => {
    const o = x as { question?: string; answer?: string; q?: string; a?: string };
    return { question: o.question ?? o.q ?? '', answer: o.answer ?? o.a ?? '' };
  });
}
