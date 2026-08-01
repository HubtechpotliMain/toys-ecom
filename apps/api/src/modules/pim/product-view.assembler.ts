import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import {
  attributes,
  brands,
  categories,
  collectionProducts,
  mediaAssets,
  productImages,
  productSpecifications,
  productVariants,
  products,
  inventory,
} from '@repo/database';
import type {
  ConversionReadiness,
  PDPView,
  ProductPreviewResponse,
  ProductView,
  ProductViewAttribute,
  ProductViewPricing,
  ProductViewVariant,
} from '@repo/types';
import { toPDPView } from '@repo/types';
import { DRIZZLE } from '../../common/constants';
import { PimRepository } from './pim.repository';
import { ProductIntelligenceService } from './product-intelligence.service';

/**
 * Assembles ProductView from catalog + PIM tables.
 * Storefront and Preview MUST go through this — never ad-hoc table joins in pages.
 * Prefer PIM rows; fall back to legacy columns during Patch 0 dual-read bridge.
 */
@Injectable()
export class ProductViewAssembler {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly repo: PimRepository,
    private readonly intelligence: ProductIntelligenceService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async assembleBySlugOrId(slugOrId: string, opts?: { includeCost?: boolean }): Promise<ProductView> {
    let [row] = await this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.slug, slugOrId), isNull(products.deletedAt)))
      .limit(1);
    if (!row) {
      [row] = await this.db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.id, slugOrId), isNull(products.deletedAt)))
        .limit(1);
    }
    if (!row) throw new NotFoundException('Product not found');
    return this.assemble(row.id, opts);
  }

  async assemble(productId: string, opts?: { includeCost?: boolean }): Promise<ProductView> {
    const includeCost = opts?.includeCost === true;
    const [p] = await this.db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), isNull(products.deletedAt)))
      .limit(1);
    if (!p) throw new NotFoundException('Product not found');

    const [category] = await this.db.select().from(categories).where(eq(categories.id, p.categoryId)).limit(1);
    const brand = p.brandId
      ? (await this.db.select().from(brands).where(eq(brands.id, p.brandId)).limit(1))[0] ?? null
      : null;

    const [ext, seo, compliance, contentRows, gifting, searchMeta, mediaRows, attrValues, intel] = await Promise.all([
      this.repo.getExtension(productId),
      this.repo.getSeo(productId),
      this.repo.getCompliance(productId),
      this.repo.getContent(productId),
      this.repo.getGifting(productId),
      this.repo.getSearchMeta(productId),
      this.repo.getMedia(productId),
      this.repo.getAttributeValuesForProduct(productId),
      this.repo.getIntelligence(productId),
    ]);

    const variants = await this.db.select().from(productVariants).where(eq(productVariants.productId, productId));
    const specs = await this.db
      .select()
      .from(productSpecifications)
      .where(eq(productSpecifications.productId, productId));
    const images = await this.db.select().from(productImages).where(eq(productImages.productId, productId));
    const collections = await this.db
      .select({ collectionId: collectionProducts.collectionId })
      .from(collectionProducts)
      .where(eq(collectionProducts.productId, productId));

    const variantIds = variants.map((v) => v.id);
    const invRows =
      variantIds.length > 0
        ? await this.db.select().from(inventory).where(inArray(inventory.variantId, variantIds))
        : [];
    const invByVariant = new Map(invRows.map((inv) => [inv.variantId, inv]));

    const attrIds = [...new Set(attrValues.map((a) => a.attributeId))];
    const attrDefs =
      attrIds.length > 0 ? await this.db.select().from(attributes).where(inArray(attributes.id, attrIds)) : [];
    const attrById = new Map(attrDefs.map((a) => [a.id, a]));

    const defaultVariant = variants.find((v) => v.isDefault) ?? variants[0];
    const price = defaultVariant?.price ?? p.basePrice;
    const compare = defaultVariant?.compareAtPrice ?? p.compareAtPrice;
    const mrp = defaultVariant?.mrp ?? compare;
    const discount =
      compare && Number(compare) > Number(price)
        ? Math.round(((Number(compare) - Number(price)) / Number(compare)) * 100)
        : null;

    const pricing: ProductViewPricing = {
      sellingPrice: String(price),
      mrp: mrp != null ? String(mrp) : null,
      compareAtPrice: compare != null ? String(compare) : null,
      ...(includeCost
        ? { costPrice: defaultVariant?.costPrice != null ? String(defaultVariant.costPrice) : null }
        : {}),
      currency: 'INR',
      gstRate: String(p.gstRate ?? '18'),
      hsnCode: p.hsnCode,
      discountPercent: discount,
    };

    const media =
      mediaRows.length > 0
        ? await (async () => {
            const assetIds = [...new Set(mediaRows.map((m) => m.assetId))];
            const assets =
              assetIds.length > 0
                ? await this.db
                    .select({
                      id: mediaAssets.id,
                      publicUrl: mediaAssets.publicUrl,
                      altText: mediaAssets.altText,
                    })
                    .from(mediaAssets)
                    .where(inArray(mediaAssets.id, assetIds))
                : [];
            const assetById = new Map(assets.map((a) => [a.id, a]));
            return mediaRows.map((m) => {
              const asset = assetById.get(m.assetId);
              return {
                id: m.id,
                productId: m.productId,
                assetId: m.assetId,
                role: m.role,
                variantId: m.variantId,
                sortOrder: m.sortOrder,
                url: asset?.publicUrl,
                alt: asset?.altText ?? null,
              };
            });
          })()
        : images.map((img, i) => ({
            id: img.id,
            productId,
            assetId: img.id,
            role: i === 0 ? 'thumbnail' : 'gallery',
            variantId: img.variantId,
            sortOrder: img.sortOrder,
            url: img.url,
            alt: img.alt ?? null,
          }));

    const attributesView: ProductViewAttribute[] = attrValues.map((a) => {
      const def = attrById.get(a.attributeId);
      return {
        attributeId: a.attributeId,
        code: def?.code ?? a.attributeId,
        label: def?.name ?? a.attributeId,
        group: 'general',
        dataType: def?.type ?? 'text',
        unit: null,
        value: a.valueText ?? a.valueNumber ?? a.valueBoolean ?? a.valueJson ?? null,
        filterable: true,
      };
    });

    const viewVariants: ProductViewVariant[] = variants.map((v) => {
      const inv = invByVariant.get(v.id);
      const qty = inv?.quantity ?? 0;
      const reserved = inv?.reservedQuantity ?? 0;
      const available = Math.max(0, qty - reserved);
      const attrs = (v.attributes ?? {}) as Record<string, string>;
      return {
        id: v.id,
        sku: v.sku,
        barcode: v.barcode,
        mpn: (v as { mpn?: string | null }).mpn ?? null,
        isDefault: v.isDefault,
        status: 'active',
        attributes: attrs,
        pricing: {
          sellingPrice: String(v.price),
          mrp: v.mrp != null ? String(v.mrp) : null,
          compareAtPrice: v.compareAtPrice != null ? String(v.compareAtPrice) : null,
          ...(includeCost ? { costPrice: v.costPrice != null ? String(v.costPrice) : null } : {}),
          currency: 'INR',
          gstRate: String(p.gstRate ?? '18'),
          hsnCode: p.hsnCode,
        },
        inventory: {
          inStock: available > 0,
          quantity: available,
          reservedQuantity: reserved,
          lowStock: available <= (inv?.lowStockThreshold ?? 5),
          lowStockThreshold: inv?.lowStockThreshold ?? 5,
          trackInventory: true,
          backorders: false,
          minOrderQty: 1,
          maxOrderQty: null,
        },
        weightGrams: v.weightGrams,
        dimensions: {
          lengthCm: v.lengthCm != null ? String(v.lengthCm) : null,
          widthCm: v.widthCm != null ? String(v.widthCm) : null,
          heightCm: v.heightCm != null ? String(v.heightCm) : null,
        },
        images: [],
      };
    });

    let content = contentRows.map((c) => ({
      id: c.id,
      productId: c.productId,
      section: c.section,
      items: c.items,
      locale: c.locale,
      sortOrder: c.sortOrder,
      generatedByAi: c.generatedByAi,
    }));
    if (content.length === 0 && p.pdpContent && typeof p.pdpContent === 'object') {
      content = legacyPdpToContent(productId, p.pdpContent as Record<string, unknown>);
    }

    const conversionReadiness = this.computeConversionReadiness({
      hasReviews: (p.reviewCount ?? 0) > 0,
      hasVideo: media.some((m) => m.role === 'video'),
      hasLifestyle: media.some((m) => m.role === 'lifestyle'),
      hasRichContent: content.length >= 2,
      hasVariants: variants.length > 0,
      hasRelated: false,
    });

    const health = intel ?? (await this.intelligence.compute(productId));

    return {
      id: p.id,
      slug: p.slug,
      status: p.status,
      visibility: ext?.visibility ?? 'catalog_search',
      general: {
        name: p.name,
        shortName: ext?.shortName,
        brand: brand
          ? { id: brand.id, name: brand.name, slug: brand.slug, logoUrl: brand.logoUrl }
          : null,
        category: category
          ? { id: category.id, name: category.name, slug: category.slug, parentId: category.parentId }
          : { id: p.categoryId, name: 'Category', slug: 'category' },
        collectionIds: collections.map((c) => c.collectionId),
        productTypeId: ext?.productTypeId,
        familyId: ext?.familyId,
        flags: {
          featured: p.isFeatured,
          trending: ext?.isTrending ?? false,
          newArrival: ext?.isNewArrival ?? false,
          bestSeller: ext?.isBestSeller ?? false,
          recommended: ext?.isRecommended ?? false,
        },
        ageMin: p.ageMin,
        ageMax: p.ageMax,
        launchAt: ext?.launchAt?.toISOString?.() ?? null,
        discontinueAt: ext?.discontinueAt?.toISOString?.() ?? null,
        shortDescription: p.shortDescription,
        description: p.description,
      },
      pricing,
      media,
      variants: viewVariants,
      attributes: attributesView,
      specifications: specs.map((s) => ({
        key: s.specKey,
        value: s.specValue,
        sortOrder: s.sortOrder,
        group: (s as { specGroup?: string | null }).specGroup ?? null,
      })),
      content,
      seo: seo
        ? {
            productId: seo.productId,
            metaTitle: seo.metaTitle ?? p.metaTitle,
            metaDescription: seo.metaDescription ?? p.metaDescription,
            focusKeyword: seo.focusKeyword,
            canonicalUrl: seo.canonicalUrl ?? p.canonicalUrl,
            ogTitle: seo.ogTitle,
            ogDescription: seo.ogDescription,
            ogImageUrl: seo.ogImageUrl ?? p.ogImageUrl,
            twitterCard: seo.twitterCard,
            robots: seo.robots,
            schemaOverride: seo.schemaOverride as Record<string, unknown> | null,
            seoScore: seo.seoScore,
            generatedByAi: seo.generatedByAi,
            approvedBy: seo.approvedBy,
            generatedAt: seo.generatedAt?.toISOString?.() ?? null,
            locale: seo.locale,
          }
        : {
            productId,
            metaTitle: p.metaTitle,
            metaDescription: p.metaDescription,
            focusKeyword: null,
            canonicalUrl: p.canonicalUrl,
            ogImageUrl: p.ogImageUrl,
            generatedByAi: false,
            locale: 'en',
          },
      compliance: compliance
        ? {
            productId: compliance.productId,
            countryOfOrigin: compliance.countryOfOrigin,
            manufacturer: compliance.manufacturer,
            importer: compliance.importer,
            packer: compliance.packer,
            customerCare: compliance.customerCare,
            bisNumber: compliance.bisNumber,
            licenseNumber: compliance.licenseNumber,
            safetyWarning: compliance.safetyWarning,
            warranty: compliance.warranty,
            returnPolicy: compliance.returnPolicy,
            extra: (compliance.extra ?? {}) as Record<string, unknown>,
          }
        : null,
      gifting: gifting
        ? {
            productId: gifting.productId,
            occasions: (gifting.occasions as string[]) ?? [],
            ageGift: gifting.ageGift,
            genderNeutral: gifting.genderNeutral,
            giftWrap: gifting.giftWrap,
            giftMessage: gifting.giftMessage,
            giftNote: gifting.giftNote,
          }
        : null,
      searchMeta: searchMeta
        ? {
            productId: searchMeta.productId,
            synonyms: (searchMeta.synonyms as string[]) ?? [],
            keywords: (searchMeta.keywords as string[]) ?? [],
            hiddenKeywords: (searchMeta.hiddenKeywords as string[]) ?? [],
            boost: searchMeta.boost,
          }
        : null,
      trust: this.autoTrust(compliance),
      intelligence: health
        ? {
            productId,
            overallScore: health.overallScore,
            generalScore: health.generalScore,
            mediaScore: health.mediaScore,
            contentScore: health.contentScore,
            seoScore: health.seoScore,
            complianceScore: health.complianceScore,
            specsScore: health.specsScore,
            searchScore: health.searchScore,
            qualityScore: health.qualityScore,
            conversionScore: health.conversionScore,
            breakdown: (health.breakdown ?? {}) as Record<string, unknown>,
            computedAt: health.computedAt?.toISOString?.() ?? null,
          }
        : null,
      extension: ext
        ? {
            productId,
            productTypeId: ext.productTypeId,
            attributeSetId: ext.attributeSetId,
            familyId: ext.familyId,
            shortName: ext.shortName,
            launchAt: ext.launchAt?.toISOString?.() ?? null,
            discontinueAt: ext.discontinueAt?.toISOString?.() ?? null,
            isTrending: ext.isTrending,
            isNewArrival: ext.isNewArrival,
            isBestSeller: ext.isBestSeller,
            isRecommended: ext.isRecommended,
            visibility: ext.visibility,
          }
        : null,
      conversionReadiness,
      reviews: {
        summary: {
          averageRating: Number(p.averageRating ?? 0),
          reviewCount: p.reviewCount ?? 0,
          breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        },
        items: [],
      },
      recommendations: {
        related: [],
        frequentlyBoughtTogether: [],
        accessories: [],
        upsell: [],
        crossSell: [],
        sameBrand: [],
        ageProgression: [],
      },
      updatedAt: p.updatedAt.toISOString(),
      publishedAt: p.publishedAt?.toISOString?.() ?? null,
    };
  }

  async preview(productId: string, viewport: 'desktop' | 'mobile' = 'desktop'): Promise<ProductPreviewResponse> {
    const product = await this.assemble(productId, { includeCost: false });
    const pdp: PDPView = toPDPView(product);
    return {
      viewport,
      product: pdp,
      health: product.intelligence ?? null,
      conversionReadiness: product.conversionReadiness!,
      completenessPercent: product.intelligence?.overallScore ?? 0,
    };
  }

  private autoTrust(compliance: Awaited<ReturnType<PimRepository['getCompliance']>>) {
    const badges = [
      { code: 'genuine', label: 'Genuine Product', icon: 'shield', source: 'auto' as const },
      { code: 'easy_returns', label: 'Easy Returns', icon: 'refresh', source: 'auto' as const },
      { code: 'secure_payment', label: 'Secure Payment', icon: 'lock', source: 'auto' as const },
      { code: 'fast_delivery', label: 'Fast Delivery', icon: 'truck', source: 'auto' as const },
    ];
    if (compliance?.bisNumber) {
      badges.unshift({ code: 'bis', label: 'BIS Certified', icon: 'badge', source: 'auto' });
    }
    return badges;
  }

  private computeConversionReadiness(input: {
    hasReviews: boolean;
    hasVideo: boolean;
    hasLifestyle: boolean;
    hasRichContent: boolean;
    hasVariants: boolean;
    hasRelated: boolean;
  }): ConversionReadiness {
    const checks = [
      { key: 'reviews', label: 'Reviews', ok: input.hasReviews },
      { key: 'videos', label: 'Videos', ok: input.hasVideo },
      { key: 'lifestyle', label: 'Lifestyle Images', ok: input.hasLifestyle },
      { key: 'content', label: 'Rich Content', ok: input.hasRichContent },
      { key: 'variants', label: 'Variants', ok: input.hasVariants },
      { key: 'related', label: 'Related Products', ok: input.hasRelated },
    ];
    const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
    return {
      score,
      checks,
      expectedConversionLabel: score >= 80 ? 'high' : score >= 50 ? 'medium' : 'low',
    };
  }
}

function legacyPdpToContent(productId: string, blob: Record<string, unknown>) {
  const out: Array<{
    id: string;
    productId: string;
    section: string;
    items: unknown;
    locale: string;
    sortOrder: number;
    generatedByAi: boolean;
  }> = [];
  const push = (section: string, items: unknown, sortOrder: number) => {
    if (items == null) return;
    if (Array.isArray(items) && items.length === 0) return;
    out.push({
      id: `legacy-${section}`,
      productId,
      section,
      items,
      locale: 'en',
      sortOrder,
      generatedByAi: false,
    });
  };
  push('key_features', blob.highlights, 0);
  push('learning_benefits', blob.developmentBenefits, 1);
  push('why_parents_love', blob.parentHighlights, 2);
  push('perfect_for', blob.perfectFor, 3);
  push('whats_included', blob.boxContents, 4);
  push('faqs', blob.faqs, 5);
  return out;
}
