import { Inject, Injectable, Logger } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { mediaAssets, mediaVariants, productImages, productMedia } from '@repo/database';
import type { ImageVariantMap, ImageVariantType } from '@repo/types';
import { IMAGE_VARIANT_TYPES } from '@repo/types';
import { DRIZZLE } from '../../common/constants';
import {
  assembleResolvedMedia,
  emptyResolvedMedia,
  type ResolvedMediaItem,
  type ResolvedProductMedia,
} from './media-resolver';

export type { ResolvedMediaItem, ResolvedProductMedia } from './media-resolver';

const VARIANT_TYPE_SET = new Set<string>(IMAGE_VARIANT_TYPES);

/**
 * Enterprise media read path — all storefront/admin projections must use this.
 * Never query product_images alone for thumbnails in list/card/PDP paths.
 */
@Injectable()
export class MediaResolverService {
  private readonly logger = new Logger(MediaResolverService.name);

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  /**
   * Batch resolve structured media for many products.
   * Cards get a thumbnail plus its DAM renditions; PDP gets every item with
   * renditions, intrinsic size and blurhash — one extra query per batch, not
   * per product.
   */
  async resolveMedia(productIds: string[]): Promise<Map<string, ResolvedProductMedia>> {
    const started = Date.now();
    const result = new Map<string, ResolvedProductMedia>();
    if (!productIds.length) return result;

    const uniqueIds = [...new Set(productIds)];
    for (const id of uniqueIds) {
      result.set(id, emptyResolvedMedia());
    }

    const rows = await this.db
      .select({
        id: productMedia.id,
        productId: productMedia.productId,
        assetId: productMedia.assetId,
        role: productMedia.role,
        variantId: productMedia.variantId,
        sortOrder: productMedia.sortOrder,
        publicUrl: mediaAssets.publicUrl,
        altText: mediaAssets.altText,
        width: mediaAssets.width,
        height: mediaAssets.height,
        blurHash: mediaAssets.blurHash,
      })
      .from(productMedia)
      .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
      .where(inArray(productMedia.productId, uniqueIds))
      .orderBy(asc(productMedia.sortOrder));

    // Renditions for every asset in this batch — a single IN query. The unique
    // (asset_id, variant_type) index means at most six rows per asset.
    const assetIds = [...new Set(rows.map((r) => r.assetId))];
    const variantsByAsset = new Map<string, ImageVariantMap>();
    if (assetIds.length) {
      const variantRows = await this.db
        .select({
          assetId: mediaVariants.assetId,
          variantType: mediaVariants.variantType,
          publicUrl: mediaVariants.publicUrl,
        })
        .from(mediaVariants)
        .where(inArray(mediaVariants.assetId, assetIds));
      for (const v of variantRows) {
        if (!VARIANT_TYPE_SET.has(v.variantType) || !v.publicUrl) continue;
        const map = variantsByAsset.get(v.assetId) ?? {};
        map[v.variantType as ImageVariantType] = v.publicUrl;
        variantsByAsset.set(v.assetId, map);
      }
    }

    const pimByProduct = new Map<string, ResolvedMediaItem[]>();
    for (const r of rows) {
      if (!r.publicUrl) continue;
      const list = pimByProduct.get(r.productId) ?? [];
      list.push({
        id: r.id,
        productId: r.productId,
        assetId: r.assetId,
        role: r.role,
        variantId: r.variantId,
        sortOrder: r.sortOrder,
        url: r.publicUrl,
        alt: r.altText ?? null,
        variants: variantsByAsset.get(r.assetId) ?? {},
        width: r.width ?? null,
        height: r.height ?? null,
        blurHash: r.blurHash ?? null,
      });
      pimByProduct.set(r.productId, list);
    }

    const needsLegacy = uniqueIds.filter((id) => (pimByProduct.get(id)?.length ?? 0) === 0);
    const legacyByProduct = new Map<
      string,
      Array<{
        url: string;
        alt: string | null;
        sortOrder: number;
        id: string;
        variantId: string | null;
        width: number | null;
        height: number | null;
        blurHash: string | null;
      }>
    >();

    if (needsLegacy.length) {
      const legacy = await this.db
        .select({
          id: productImages.id,
          productId: productImages.productId,
          url: productImages.url,
          alt: productImages.alt,
          sortOrder: productImages.sortOrder,
          variantId: productImages.variantId,
          width: productImages.width,
          height: productImages.height,
          blurHash: productImages.blurHash,
        })
        .from(productImages)
        .where(inArray(productImages.productId, needsLegacy))
        .orderBy(asc(productImages.sortOrder));

      for (const img of legacy) {
        const list = legacyByProduct.get(img.productId) ?? [];
        list.push({
          id: img.id,
          url: img.url,
          alt: img.alt ?? null,
          sortOrder: img.sortOrder,
          variantId: img.variantId ?? null,
          width: img.width ?? null,
          height: img.height ?? null,
          blurHash: img.blurHash ?? null,
        });
        legacyByProduct.set(img.productId, list);
      }
    }

    for (const id of uniqueIds) {
      result.set(
        id,
        assembleResolvedMedia(id, pimByProduct.get(id) ?? [], legacyByProduct.get(id) ?? []),
      );
    }

    this.logger.log(
      JSON.stringify({
        msg: 'media_resolver.resolve',
        productCount: uniqueIds.length,
        pimHits: pimByProduct.size,
        legacyFallbacks: needsLegacy.length,
        assetsWithVariants: variantsByAsset.size,
        durationMs: Date.now() - started,
      }),
    );

    return result;
  }
}
