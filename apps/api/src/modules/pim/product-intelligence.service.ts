import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import {
  pimProductExtensions,
  productCompliance,
  productContent,
  productImages,
  productMedia,
  productSeo,
  productSpecifications,
  products,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { PimRepository } from './pim.repository';

/**
 * Product Intelligence — multi-dimensional health scoring.
 * Each dimension 0–100; overall = weighted blend. Stored for fast dashboards.
 */
@Injectable()
export class ProductIntelligenceService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly repo: PimRepository,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async compute(productId: string) {
    const [p] = await this.db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!p) return null;

    const [seo, compliance, content, specs, images, media, ext, searchMeta] = await Promise.all([
      this.repo.getSeo(productId),
      this.repo.getCompliance(productId),
      this.repo.getContent(productId),
      this.db.select({ c: sql<number>`count(*)` }).from(productSpecifications).where(eq(productSpecifications.productId, productId)),
      this.db.select({ c: sql<number>`count(*)` }).from(productImages).where(eq(productImages.productId, productId)),
      this.db.select({ c: sql<number>`count(*)` }).from(productMedia).where(eq(productMedia.productId, productId)),
      this.repo.getExtension(productId),
      this.repo.getSearchMeta(productId),
    ]);

    const specCount = Number(specs[0]?.c ?? 0);
    const imageCount = Number(images[0]?.c ?? 0) + Number(media[0]?.c ?? 0);
    const reviewCount = p.reviewCount ?? 0;
    const averageRating = p.averageRating ? parseFloat(p.averageRating) : 0;

    // General: name, desc, brand, category, type assigned
    const general = score([
      Boolean(p.name?.trim()),
      Boolean(p.shortDescription?.trim()) && Boolean(p.description?.trim()),
      Boolean(p.brandId),
      Boolean(p.categoryId),
      Boolean(ext?.productTypeId),
    ]);

    // Media: has images (and alt coverage proxy)
    const mediaScore = clamp(imageCount >= 4 ? 100 : imageCount >= 2 ? 75 : imageCount >= 1 ? 50 : 0);

    // Content: structured sections present
    const sections = new Set(content.map((c) => c.section));
    const contentCoverage = ['key_features', 'learning_benefits', 'why_parents_love', 'safety', 'whats_included', 'care', 'faqs'].filter((s) =>
      sections.has(s),
    ).length;
    const contentScore = clamp(Math.round((contentCoverage / 7) * 100));

    // SEO: title + description + focus keyword + OG
    const seoScore = score([
      Boolean(seo?.metaTitle?.trim() || p.metaTitle?.trim()),
      Boolean(seo?.metaDescription?.trim() || p.metaDescription?.trim()),
      Boolean(seo?.focusKeyword?.trim()),
      Boolean(seo?.ogTitle?.trim() || seo?.ogDescription?.trim()),
    ]);

    // Compliance: manufacturer + origin + (BIS or warning)
    const complianceScore = score([
      Boolean(compliance?.manufacturer?.trim()),
      Boolean(compliance?.countryOfOrigin),
      Boolean(compliance?.bisNumber?.trim() || compliance?.safetyWarning?.trim()),
    ]);

    // Specs
    const specsScore = clamp(specCount >= 6 ? 100 : specCount >= 3 ? 70 : specCount >= 1 ? 40 : 0);

    // Quality (legacy-style): reuse general+media+seo blend
    const qualityScore = Math.round(general * 0.4 + mediaScore * 0.3 + seoScore * 0.3);

    // Search readiness: searchMeta completeness + media/seo signals
    const searchMetaChecks = [
      Boolean(searchMeta?.keywords?.length),
      Boolean(searchMeta?.synonyms?.length),
      searchMeta?.boost != null && searchMeta.boost > 0,
      seoScore >= 50,
      mediaScore >= 50,
    ];
    const searchScore = Math.round(
      (searchMetaChecks.filter(Boolean).length / searchMetaChecks.length) * 60 + qualityScore * 0.4,
    );

    // Conversion readiness: content depth + reviews + trust/compliance
    const conversionChecks = [
      contentScore >= 60,
      complianceScore >= 66,
      mediaScore >= 50,
      reviewCount >= 3,
      averageRating >= 4,
    ];
    const conversionScore = Math.round(
      (conversionChecks.filter(Boolean).length / conversionChecks.length) * 70 + qualityScore * 0.3,
    );

    const recommendations: string[] = [];
    if (imageCount < 4) recommendations.push(imageCount === 0 ? 'Add product gallery images' : 'Add more gallery images (target 4+)');
    if (!sections.has('care')) recommendations.push('Add care instructions content section');
    if (!compliance?.countryOfOrigin) recommendations.push('Set country of origin (COO)');
    if (!compliance?.manufacturer?.trim()) recommendations.push('Add manufacturer details');
    if (!searchMeta?.keywords?.length) recommendations.push('Add search keywords');
    if (!searchMeta?.synonyms?.length) recommendations.push('Add search synonyms');
    if (searchMeta?.boost == null || searchMeta.boost <= 0) recommendations.push('Set search boost for merchandising');
    if (seoScore < 66) recommendations.push('Complete SEO metadata (title, description, focus keyword)');
    if (specCount < 3) recommendations.push('Add product specifications (target 6+)');
    if (!sections.has('faqs')) recommendations.push('Add parent-facing FAQs');
    if (reviewCount < 3) recommendations.push('Encourage customer reviews');

    const overall = Math.round(
      general * 0.18 + mediaScore * 0.14 + contentScore * 0.16 + seoScore * 0.18 + complianceScore * 0.12 + specsScore * 0.12 + qualityScore * 0.1,
    );

    const breakdown = {
      general,
      media: mediaScore,
      content: contentScore,
      seo: seoScore,
      compliance: complianceScore,
      specs: specsScore,
      quality: qualityScore,
      search: searchScore,
      conversion: conversionScore,
      imageCount,
      specCount,
      reviewCount,
      averageRating,
      sections: [...sections],
      recommendations,
    };

    const row = await this.repo.upsertIntelligence(productId, {
      overallScore: overall,
      generalScore: general,
      mediaScore,
      contentScore,
      seoScore,
      complianceScore,
      specsScore,
      searchScore,
      qualityScore,
      conversionScore,
      breakdown,
      computedAt: new Date(),
    });
    return row;
  }
}

function score(checks: boolean[]): number {
  if (!checks.length) return 0;
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}
