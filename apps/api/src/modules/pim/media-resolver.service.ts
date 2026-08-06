import { Inject, Injectable, Logger } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { mediaAssets, productImages, productMedia } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import {
  assembleResolvedMedia,
  emptyResolvedMedia,
  type ResolvedMediaItem,
  type ResolvedProductMedia,
} from './media-resolver';

export type { ResolvedMediaItem, ResolvedProductMedia } from './media-resolver';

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
   * Today: thumbnail for cards. Later: hover, quick view, widgets — same API.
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
      })
      .from(productMedia)
      .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
      .where(inArray(productMedia.productId, uniqueIds))
      .orderBy(asc(productMedia.sortOrder));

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
      });
      pimByProduct.set(r.productId, list);
    }

    const needsLegacy = uniqueIds.filter((id) => (pimByProduct.get(id)?.length ?? 0) === 0);
    const legacyByProduct = new Map<
      string,
      Array<{ url: string; alt: string | null; sortOrder: number; id: string; variantId: string | null }>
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
        durationMs: Date.now() - started,
      }),
    );

    return result;
  }
}
