import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import {
  attributes,
  brands,
  categories,
  subcategories,
  collectionProducts,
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
import { normalizeStringArray, resolveVariantPricing } from '@repo/utils';
import { DRIZZLE } from '../../common/constants';
import { PimRepository } from './pim.repository';
import { ProductIntelligenceService } from './product-intelligence.service';
import { MediaResolverService } from './media-resolver.service';

/**
 * Assembles ProductView from catalog + PIM tables.
 * Storefront and Preview MUST go through this — never ad-hoc table joins in pages.
 * Prefer PIM rows; fall back to legacy columns during Patch 0 dual-read bridge.
 */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ProductViewAssembler {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly repo: PimRepository,
    private readonly intelligence: ProductIntelligenceService,
    private readonly mediaResolver: MediaResolverService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  /**
   * `publicOnly` is for storefront reads: an inactive (draft, unpublished or
   * hidden) product is reported as not found, the same rule the public listing
   * applies. Admin reads leave it off so the wizard and preview still load drafts.
   */
  async assembleBySlugOrId(
    slugOrId: string,
    opts?: { includeCost?: boolean; publicOnly?: boolean },
  ): Promise<ProductView> {
    // One round-trip, not two. This used to query by slug and then, on a miss,
    // query again by id — so every id-based lookup (admin preview, related
    // products) paid a guaranteed wasted round-trip before it started.
    //
    // The id comparison is guarded by a UUID check because `products.id` is a
    // uuid column: passing a slug like "wooden-train" to `eq(products.id, ...)`
    // makes Postgres fail the whole statement with a cast error rather than
    // simply not matching.
    const matchesId = UUID_PATTERN.test(slugOrId);
    const [row] = await this.db
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          matchesId
            ? or(eq(products.slug, slugOrId), eq(products.id, slugOrId))
            : sql`lower(${products.slug}) = lower(${slugOrId})`,
          isNull(products.deletedAt),
          opts?.publicOnly ? eq(products.isActive, true) : undefined,
        ),
      )
      .limit(1);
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

    // category/brand/subcategory are all independent lookups — resolved in one
    // parallel round-trip instead of sequential awaits.
    const [[category], brandRows, subcategoryRows] = await Promise.all([
      this.db.select().from(categories).where(eq(categories.id, p.categoryId)).limit(1),
      p.brandId
        ? this.db.select().from(brands).where(eq(brands.id, p.brandId)).limit(1)
        : Promise.resolve([]),
      p.subcategoryId
        ? this.db.select().from(subcategories).where(eq(subcategories.id, p.subcategoryId)).limit(1)
        : Promise.resolve([]),
    ]);
    const brand = brandRows[0] ?? null;
    const subcategory = subcategoryRows[0] ?? null;

    const [ext, seo, compliance, contentRows, gifting, searchMeta, attrValues, intel, resolvedMediaMap] =
      await Promise.all([
        this.repo.getExtension(productId),
        this.repo.getSeo(productId),
        this.repo.getCompliance(productId),
        this.repo.getContent(productId),
        this.repo.getGifting(productId),
        this.repo.getSearchMeta(productId),
        this.repo.getAttributeValuesForProduct(productId),
        this.repo.getIntelligence(productId),
        this.mediaResolver.resolveMedia([productId]),
      ]);

    // variants/specs/collections/attrDefs are four independent lookups (attrIds
    // is already known from attrValues, resolved in the Promise.all above) —
    // were 4 sequential round-trips; only invRows genuinely depends on variants.
    const attrIds = [...new Set(attrValues.map((a) => a.attributeId))];
    const [variants, specs, collections, attrDefs] = await Promise.all([
      this.db
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt))),
      this.db.select().from(productSpecifications).where(eq(productSpecifications.productId, productId)),
      this.db
        .select({ collectionId: collectionProducts.collectionId })
        .from(collectionProducts)
        .where(eq(collectionProducts.productId, productId)),
      attrIds.length > 0
        ? this.db.select().from(attributes).where(inArray(attributes.id, attrIds))
        : Promise.resolve([]),
    ]);
    const attrById = new Map(attrDefs.map((a) => [a.id, a]));

    const variantIds = variants.map((v) => v.id);
    const invRows =
      variantIds.length > 0
        ? await this.db.select().from(inventory).where(inArray(inventory.variantId, variantIds))
        : [];
    const invByVariant = new Map(invRows.map((inv) => [inv.variantId, inv]));

    const defaultVariant = variants.find((v) => v.isDefault) ?? variants[0];

    // What a variant with no MRP of its own inherits: the default variant's
    // MRP, then its legacy compare-at, then the product's. Resolved once here
    // so the product page, the cards, the cart and the admin all show the same
    // pair — previously each derived it differently and they disagreed.
    const pricingFallback = {
      basePrice: p.basePrice,
      mrp: defaultVariant?.mrp ?? defaultVariant?.compareAtPrice ?? p.compareAtPrice,
      compareAtPrice: p.compareAtPrice,
    };

    const defaultResolved = resolveVariantPricing(
      {
        price: defaultVariant?.price ?? p.basePrice,
        mrp: defaultVariant?.mrp,
        compareAtPrice: defaultVariant?.compareAtPrice,
      },
      { basePrice: p.basePrice, mrp: p.compareAtPrice, compareAtPrice: p.compareAtPrice },
    );

    const pricing: ProductViewPricing = {
      sellingPrice: defaultResolved.sellingPrice,
      mrp: defaultResolved.mrp,
      mrpInherited: defaultResolved.mrpInherited,
      compareAtPrice:
        defaultVariant?.compareAtPrice != null
          ? String(defaultVariant.compareAtPrice)
          : p.compareAtPrice != null
            ? String(p.compareAtPrice)
            : null,
      ...(includeCost
        ? { costPrice: defaultVariant?.costPrice != null ? String(defaultVariant.costPrice) : null }
        : {}),
      currency: 'INR',
      gstRate: String(p.gstRate ?? '18'),
      hsnCode: p.hsnCode,
      // Computed from the MRP that is actually shown. It used to be derived
      // from `compare_at_price` while the page displayed `mrp`, so a product
      // could advertise "₹1,999" struck through beside a "10% off" badge that
      // belonged to a different number entirely.
      discountPercent: defaultResolved.discountPercent,
    };

    const resolved = resolvedMediaMap.get(productId);
    const media = (resolved?.items ?? []).map((m) => ({
      id: m.id,
      productId: m.productId,
      assetId: m.assetId,
      role: m.role,
      variantId: m.variantId,
      sortOrder: m.sortOrder,
      url: m.url,
      alt: m.alt,
      variants: m.variants,
      width: m.width,
      height: m.height,
      blurHash: m.blurHash,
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
          ...(() => {
            const r = resolveVariantPricing(
              { price: v.price, mrp: v.mrp, compareAtPrice: v.compareAtPrice },
              pricingFallback,
            );
            return {
              sellingPrice: r.sellingPrice,
              mrp: r.mrp,
              mrpInherited: r.mrpInherited,
              discountPercent: r.discountPercent,
            };
          })(),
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
        images: media.filter((m) => m.variantId === v.id),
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
      hasVideo: resolved?.hasVideo ?? media.some((m) => m.role === 'video'),
      hasLifestyle: (resolved?.lifestyle.length ?? 0) > 0 || media.some((m) => m.role === 'lifestyle'),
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
        subcategory: subcategory
          ? { id: subcategory.id, name: subcategory.name, slug: subcategory.slug, parentId: category?.id ?? null }
          : null,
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
            occasions: normalizeStringArray(gifting.occasions),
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
            synonyms: normalizeStringArray(searchMeta.synonyms),
            keywords: normalizeStringArray(searchMeta.keywords),
            hiddenKeywords: normalizeStringArray(searchMeta.hiddenKeywords),
            boost: searchMeta.boost,
          }
        : null,
      trust: this.autoTrust(compliance, brand),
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

  /**
   * Trust badges derived from recorded facts only. "BIS Certified" needs a BIS
   * number; "Genuine Product" needs the brand to be marked an official partner
   * or a licence number on the product. It used to be added to every product,
   * including unbranded items and items named after licensed characters with
   * no licence on file.
   */
  autoTrust(
    compliance: Awaited<ReturnType<PimRepository['getCompliance']>>,
    brand: { isOfficialPartner?: boolean | null } | null,
  ) {
    const badges: Array<{ code: string; label: string; icon: string; source: 'auto' }> = [
      { code: 'easy_returns', label: 'Easy Returns', icon: 'refresh', source: 'auto' },
      { code: 'secure_payment', label: 'Secure Payment', icon: 'lock', source: 'auto' },
      { code: 'fast_delivery', label: 'Fast Delivery', icon: 'truck', source: 'auto' },
    ];
    if (brand?.isOfficialPartner || compliance?.licenseNumber?.trim()) {
      badges.unshift({ code: 'genuine', label: 'Genuine Product', icon: 'shield', source: 'auto' });
    }
    if (compliance?.bisNumber?.trim()) {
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
