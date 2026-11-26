import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, Optional, forwardRef } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { AuditService } from '../../../audit/audit.service';
import { CatalogCacheService } from '../../../catalog/catalog-cache.service';
import { SearchSyncPublisherService } from '../../../search/sync/search-sync-publisher.service';
import { AltGalleryRepository, NEEDS_MANUAL, entityFor, type TargetKind } from './alt-gallery.repository';

export type AltApplySource = 'bulk_review' | 'wizard' | 'media_library' | 'legacy_review' | 'claude_alt_review';

export interface AltApplyTarget {
  kind: TargetKind;
  /** media_assets.id or product_images.id */
  id: string;
}

export interface AltApplyResult {
  target: AltApplyTarget;
  alt: string;
  previous: string | null;
  /** Products whose storefront page shows this image (and were revalidated). */
  productIds: string[];
  legacyRowsUpdated: number;
}

/** product_images.alt is varchar(255); keep media_assets to the same limit. */
const ALT_DB_MAX = 255;

/**
 * THE way approved alt text reaches the website. Every flow (bulk review,
 * wizard, Media Library, the old review queue) calls applyApprovedAlt().
 *
 * - PIM image: media_assets.alt_text (what media-resolver.service.ts serves).
 *   Legacy product_images rows with the same URL are updated too, so the
 *   two tables never disagree.
 * - Legacy-only image: product_images.alt.
 *
 * With a draftId, the write and "mark approved" happen in one transaction,
 * write first: if either fails nothing changes and the draft stays undecided.
 * Then the same side effects as other product writes run: catalogue cache
 * clear + storefront revalidation (onProductWrite) and a search upsert.
 */
@Injectable()
export class AltApplyService {
  private readonly logger = new Logger(AltApplyService.name);

  constructor(
    private readonly repo: AltGalleryRepository,
    @Optional() private readonly audit?: AuditService,
    @Optional() @Inject(forwardRef(() => CatalogCacheService)) private readonly catalogCache?: CatalogCacheService,
    @Optional() @Inject(forwardRef(() => SearchSyncPublisherService)) private readonly searchSync?: SearchSyncPublisherService,
  ) {}

  async applyApprovedAlt(
    target: AltApplyTarget,
    altInput: string,
    adminId: string | undefined,
    opts: { draftId?: string; source: AltApplySource; decorative?: boolean; draftPayload?: Record<string, unknown> },
  ): Promise<AltApplyResult> {
    const alt = altInput.replace(/\s+/g, ' ').trim();
    if (!alt && !opts.decorative) throw new BadRequestException('Alt text is empty. Mark the image decorative to leave it blank.');
    if (alt.length > ALT_DB_MAX) throw new BadRequestException(`Alt text must be at most ${ALT_DB_MAX} characters`);
    if (/<[a-z/][^>]*>/i.test(alt)) throw new BadRequestException('Alt text cannot contain HTML');

    const { previous, productIds, legacyRowsUpdated } = await this.repo.db.transaction(async (tx) => {
      const run = async (q: ReturnType<typeof sql>) => {
        const res = (await tx.execute(q)) as unknown;
        return (Array.isArray(res) ? res : ((res as { rows?: unknown[] })?.rows ?? [])) as Array<Record<string, unknown>>;
      };
      let prev: string | null = null;
      let pids: string[] = [];
      let legacyCount = 0;

      if (target.kind === 'asset') {
        const [asset] = await run(sql`SELECT alt_text, public_url FROM media_assets WHERE id = ${target.id}::uuid AND deleted_at IS NULL FOR UPDATE`);
        if (!asset) throw new NotFoundException('Image not found');
        prev = (asset.alt_text as string | null) ?? null;
        await run(sql`UPDATE media_assets SET alt_text = ${alt}, updated_by = ${adminId ?? null}, updated_at = now() WHERE id = ${target.id}::uuid`);
        pids = (await run(sql`SELECT DISTINCT product_id FROM product_media WHERE asset_id = ${target.id}::uuid`)).map((r) => String(r.product_id));
        if (pids.length && asset.public_url) {
          const mirrored = await run(sql`
            UPDATE product_images SET alt = ${alt || null}, updated_at = now()
            WHERE url = ${String(asset.public_url)} AND product_id IN (${sql.join(pids.map((p) => sql`${p}::uuid`), sql`, `)})
            RETURNING id`);
          legacyCount = mirrored.length;
        }
      } else {
        const [img] = await run(sql`SELECT alt, product_id FROM product_images WHERE id = ${target.id}::uuid FOR UPDATE`);
        if (!img) throw new NotFoundException('Image not found (it may have been replaced since the draft was written)');
        prev = (img.alt as string | null) ?? null;
        await run(sql`UPDATE product_images SET alt = ${alt || null}, updated_at = now() WHERE id = ${target.id}::uuid`);
        pids = [String(img.product_id)];
        legacyCount = 1;
      }

      if (opts.draftId) {
        const stored = { ...(opts.draftPayload ?? {}), alt, previous: prev, appliedVia: opts.source };
        const marked = await run(sql`
          UPDATE ai_generated_content
          SET status = 'approved', content = ${JSON.stringify(stored)}, approved_by = ${adminId ?? null}, approved_at = now(), updated_at = now()
          WHERE id = ${opts.draftId}::uuid AND entity_type = ${entityFor(target.kind)} AND entity_id = ${target.id}::uuid
            AND status IN ('draft', ${NEEDS_MANUAL})
          RETURNING id`);
        // Throwing rolls the alt write back: the draft was decided by someone else meanwhile.
        if (!marked.length) throw new ConflictException('This draft was already approved, rejected or replaced by a newer run');
      }
      return { previous: prev, productIds: pids, legacyRowsUpdated: legacyCount };
    });

    for (const pid of productIds) {
      await this.catalogCache?.onProductWrite('ai_alt_approved', pid).catch((err) => this.logger.warn(`cache/revalidate after alt approval failed: ${String(err)}`));
      await Promise.resolve(this.searchSync?.publishProductUpsert(pid, 'ai_alt_approved')).catch(() => undefined);
    }
    this.audit?.recordSafe(
      { adminUserId: adminId },
      {
        action: 'ai_alt_approved',
        entityType: entityFor(target.kind),
        entityId: target.id,
        module: 'ai',
        oldValues: { alt: previous },
        newValues: { alt, draftId: opts.draftId ?? null, source: opts.source, decorative: opts.decorative === true, productIds },
      },
    );
    return { target, alt, previous, productIds, legacyRowsUpdated };
  }
}
