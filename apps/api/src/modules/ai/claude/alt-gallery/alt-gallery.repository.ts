import { Inject, Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { readDraftProviders, tagDraftProvider } from '../draft-provider';
import type { AiProvider } from '../../provider-selection/provider-selection.types';
import { DRIZZLE } from '../../../../common/constants';

type Row = Record<string, unknown>;

/** Draft rows: the media asset for PIM images, the product_images row only for legacy-only products. */
export const ASSET_ENTITY = 'media_asset';
export const LEGACY_ENTITY = 'product_image';
export const ALT_CONTENT_TYPE = 'alt_text';
export const NEEDS_MANUAL = 'needs_manual';
/** Statuses that still wait for a person; a new run supersedes them. */
export const UNDECIDED = ['draft', NEEDS_MANUAL] as const;
export const BULK_ALT_JOB_TYPE = 'bulk_image_alt';

export type TargetKind = 'asset' | 'legacy';

export interface AltTarget {
  kind: TargetKind;
  /** media_assets.id (asset) or product_images.id (legacy). */
  id: string;
  /** Gallery order, 1-based. */
  position: number;
  url: string;
  variants: Record<string, string>;
  currentAlt: string | null;
  /** Products this asset is attached to (shared assets change everywhere). */
  usageCount: number;
  /** Legacy product_images rows of the same product with the same URL: updated together. */
  mirrorLegacyIds: string[];
  width: number | null;
  height: number | null;
}

export interface ProductGallery {
  productId: string;
  name: string;
  slug: string;
  status: string;
  images: AltTarget[];
}

export const entityFor = (kind: TargetKind) => (kind === 'asset' ? ASSET_ENTITY : LEGACY_ENTITY);

const uuidList = (ids: string[]) => sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);

@Injectable()
export class AltGalleryRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  get db() {
    return this.drizzle.db;
  }

  /** draft id -> provider recorded by migration 0100 (empty before it runs). */
  draftProviders(ids: string[]) {
    return readDraftProviders(this.db, ids);
  }

  async rows(query: SQL): Promise<Row[]> {
    const res = (await this.db.execute(query)) as unknown;
    if (Array.isArray(res)) return res as Row[];
    const wrapped = (res as { rows?: Row[] })?.rows;
    return Array.isArray(wrapped) ? wrapped : [];
  }

  /**
   * Every product's gallery in storefront order, using the same rule as
   * media-resolver.service.ts: PIM media when the product has any, else the
   * legacy product_images rows. Videos and trashed assets are left out.
   */
  async galleries(productIds: string[], opts: { withVariants?: boolean } = {}): Promise<Map<string, ProductGallery>> {
    const out = new Map<string, ProductGallery>();
    const ids = [...new Set(productIds)];
    if (!ids.length) return out;

    for (const p of await this.rows(sql`
      SELECT id, name, slug, status FROM products WHERE id IN (${uuidList(ids)}) AND deleted_at IS NULL`)) {
      out.set(String(p.id), { productId: String(p.id), name: String(p.name ?? ''), slug: String(p.slug ?? ''), status: String(p.status ?? ''), images: [] });
    }
    if (!out.size) return out;
    const live = [...out.keys()];

    const pim = await this.rows(sql`
      SELECT pm.product_id, pm.asset_id, pm.sort_order, ma.public_url, ma.alt_text, ma.width, ma.height,
        (SELECT COUNT(DISTINCT pm2.product_id)::int FROM product_media pm2 WHERE pm2.asset_id = pm.asset_id) AS usage_count
      FROM product_media pm
      JOIN media_assets ma ON ma.id = pm.asset_id
      WHERE pm.product_id IN (${uuidList(live)})
        AND pm.role <> 'video' AND ma.mime_type LIKE 'image/%'
        AND ma.trashed_at IS NULL AND ma.deleted_at IS NULL
      ORDER BY pm.product_id, pm.sort_order, pm.id`);

    const variants = new Map<string, Record<string, string>>();
    const assetIds = [...new Set(pim.map((r) => String(r.asset_id)))];
    if (opts.withVariants !== false && assetIds.length) {
      for (const v of await this.rows(sql`
        SELECT asset_id, variant_type, public_url FROM media_variants WHERE asset_id IN (${uuidList(assetIds)})`)) {
        const map = variants.get(String(v.asset_id)) ?? {};
        if (v.public_url) map[String(v.variant_type)] = String(v.public_url);
        variants.set(String(v.asset_id), map);
      }
    }

    const legacy = await this.rows(sql`
      SELECT id, product_id, url, alt, sort_order, width, height FROM product_images
      WHERE product_id IN (${uuidList(live)}) ORDER BY product_id, sort_order, id`);
    const legacyByProduct = new Map<string, Row[]>();
    for (const r of legacy) legacyByProduct.set(String(r.product_id), [...(legacyByProduct.get(String(r.product_id)) ?? []), r]);

    for (const r of pim) {
      const g = out.get(String(r.product_id));
      if (!g || g.images.some((i) => i.id === String(r.asset_id))) continue; // one asset, two roles: describe once
      const url = String(r.public_url ?? '');
      g.images.push({
        kind: 'asset',
        id: String(r.asset_id),
        position: g.images.length + 1,
        url,
        variants: variants.get(String(r.asset_id)) ?? {},
        currentAlt: (r.alt_text as string | null) ?? null,
        usageCount: Math.max(1, Number(r.usage_count ?? 1)),
        mirrorLegacyIds: (legacyByProduct.get(g.productId) ?? []).filter((l) => String(l.url) === url).map((l) => String(l.id)),
        width: r.width == null ? null : Number(r.width),
        height: r.height == null ? null : Number(r.height),
      });
    }
    for (const g of out.values()) {
      if (g.images.length) continue;
      for (const l of legacyByProduct.get(g.productId) ?? []) {
        g.images.push({
          kind: 'legacy',
          id: String(l.id),
          position: g.images.length + 1,
          url: String(l.url ?? ''),
          variants: {},
          currentAlt: (l.alt as string | null) ?? null,
          usageCount: 1,
          mirrorLegacyIds: [],
          width: l.width == null ? null : Number(l.width),
          height: l.height == null ? null : Number(l.height),
        });
      }
    }
    return out;
  }

  /** Products a catalogue filter selects, before the alt-status filter (computed in code). */
  async filteredProductIds(f: { status?: string; categoryId?: string; brandId?: string; search?: string; productIds?: string[]; limit: number }): Promise<string[]> {
    const where: SQL[] = [sql`p.deleted_at IS NULL`];
    if (f.status && f.status !== 'any') where.push(sql`p.status = ${f.status}`);
    if (f.categoryId) where.push(sql`(p.category_id = ${f.categoryId}::uuid OR p.subcategory_id = ${f.categoryId}::uuid)`);
    if (f.brandId) where.push(sql`p.brand_id = ${f.brandId}::uuid`);
    if (f.search?.trim()) where.push(sql`(p.name ILIKE ${'%' + f.search.trim() + '%'} OR p.slug ILIKE ${'%' + f.search.trim() + '%'})`);
    if (f.productIds?.length) where.push(sql`p.id IN (${uuidList(f.productIds)})`);
    const rows = await this.rows(sql`
      SELECT p.id FROM products p WHERE ${sql.join(where, sql` AND `)}
      ORDER BY p.created_at, p.id LIMIT ${f.limit}`);
    return rows.map((r) => String(r.id));
  }

  /** Per product: undecided alt drafts, and when it was last drafted. */
  async draftStats(productIds: string[]): Promise<Map<string, { pending: number; needsManual: number; lastRunAt: string | null }>> {
    const out = new Map<string, { pending: number; needsManual: number; lastRunAt: string | null }>();
    if (!productIds.length) return out;
    for (const r of await this.rows(sql`
      SELECT d.content::jsonb->>'productId' AS product_id,
        COUNT(*) FILTER (WHERE d.status = 'draft')::int AS pending,
        COUNT(*) FILTER (WHERE d.status = ${NEEDS_MANUAL})::int AS needs_manual,
        MAX(d.created_at) AS last_run_at
      FROM ai_generated_content d
      WHERE d.content_type = ${ALT_CONTENT_TYPE} AND d.entity_type IN (${ASSET_ENTITY}, ${LEGACY_ENTITY})
        AND d.content LIKE '{%' AND d.content::jsonb->>'productId' IN (${sql.join(productIds.map((id) => sql`${id}`), sql`, `)})
      GROUP BY 1`)) {
      out.set(String(r.product_id), {
        pending: Number(r.pending ?? 0),
        needsManual: Number(r.needs_manual ?? 0),
        lastRunAt: r.last_run_at ? new Date(String(r.last_run_at)).toISOString() : null,
      });
    }
    return out;
  }

  /** Products with an alt-text job queued or running right now. */
  async productsInActiveJobs(): Promise<Set<string>> {
    const rows = await this.rows(sql`
      SELECT DISTINCT jsonb_array_elements(payload->'items')->>'key' AS product_id
      FROM ai_jobs WHERE job_type = ${BULK_ALT_JOB_TYPE} AND status IN ('pending', 'processing')`);
    return new Set(rows.map((r) => String(r.product_id)));
  }

  /**
   * Replace a target's undecided drafts with a new row, in one statement
   * pair inside a transaction so a re-run never leaves two waiting drafts.
   */
  async replaceDraft(input: {
    kind: TargetKind;
    targetId: string;
    status: 'draft' | typeof NEEDS_MANUAL;
    payload: Record<string, unknown>;
    model: string;
    promptVersion: string;
    tokenCount: number;
    /** Which provider wrote it (recorded after the insert; see tagDraftProvider). */
    provider?: AiProvider;
  }): Promise<string | null> {
    const entity = entityFor(input.kind);
    const id = await this.db.transaction(async (tx) => {
      await tx.execute(sql`
        UPDATE ai_generated_content SET status = 'superseded', updated_at = now()
        WHERE entity_type = ${entity} AND entity_id = ${input.targetId}::uuid
          AND content_type = ${ALT_CONTENT_TYPE} AND status IN ('draft', ${NEEDS_MANUAL})`);
      const res = (await tx.execute(sql`
        INSERT INTO ai_generated_content (entity_type, entity_id, content_type, content, status, model, prompt_version, token_count)
        VALUES (${entity}, ${input.targetId}::uuid, ${ALT_CONTENT_TYPE}, ${JSON.stringify(input.payload)}, ${input.status},
                ${input.model.slice(0, 50)}, ${input.promptVersion.slice(0, 20)}, ${Math.round(input.tokenCount)})
        RETURNING id`)) as unknown;
      const rows = Array.isArray(res) ? res : ((res as { rows?: Row[] })?.rows ?? []);
      return rows[0]?.id ? String(rows[0].id) : null;
    });
    if (id) await tagDraftProvider(this.db, [id], input.provider ?? 'claude');
    return id;
  }

  /** USD recorded for one provider's image work (alt text, media metadata). */
  async imageSpend(provider: AiProvider = 'claude'): Promise<{ usd: number; calls: number; inputTokens: number; outputTokens: number; products: number }> {
    const [r] = await this.rows(sql`
      SELECT COALESCE(SUM(estimated_cost), 0)::float AS usd, COUNT(*)::int AS calls,
        COALESCE(SUM(prompt_tokens), 0)::bigint AS input_tokens, COALESCE(SUM(completion_tokens), 0)::bigint AS output_tokens,
        COUNT(DISTINCT metadata->>'productId')::int AS products
      FROM ai_request_logs WHERE provider = ${provider} AND module = 'image'`);
    return {
      usd: Number(r?.usd ?? 0),
      calls: Number(r?.calls ?? 0),
      inputTokens: Number(r?.input_tokens ?? 0),
      outputTokens: Number(r?.output_tokens ?? 0),
      products: Number(r?.products ?? 0),
    };
  }

  /**
   * Which product and which storefront image an id from the admin refers to.
   * A legacy product_images id on a PIM product maps to the media asset with
   * the same URL, because that is the row the storefront actually reads.
   */
  async locateImage(imageId: string): Promise<{ productId: string; kind: TargetKind; targetId: string } | null> {
    const [legacy] = await this.rows(sql`SELECT id, product_id, url FROM product_images WHERE id = ${imageId}::uuid LIMIT 1`);
    if (legacy) {
      const [asset] = await this.rows(sql`
        SELECT ma.id FROM product_media pm JOIN media_assets ma ON ma.id = pm.asset_id
        WHERE pm.product_id = ${String(legacy.product_id)}::uuid AND ma.public_url = ${String(legacy.url)} AND ma.deleted_at IS NULL
        LIMIT 1`);
      return asset
        ? { productId: String(legacy.product_id), kind: 'asset', targetId: String(asset.id) }
        : { productId: String(legacy.product_id), kind: 'legacy', targetId: String(legacy.id) };
    }
    const [pm] = await this.rows(sql`SELECT product_id FROM product_media WHERE asset_id = ${imageId}::uuid ORDER BY created_at LIMIT 1`);
    return pm ? { productId: String(pm.product_id), kind: 'asset', targetId: imageId } : null;
  }

  /** Where a non-product asset is used: banner titles, category/brand names, CMS page titles. */
  async assetUsage(assetId: string): Promise<string[]> {
    const rows = await this.rows(sql`
      SELECT u.entity_type, u.field,
        COALESCE(
          (SELECT name FROM categories WHERE id = u.entity_id),
          (SELECT name FROM brands WHERE id = u.entity_id),
          (SELECT name FROM products WHERE id = u.entity_id)
        ) AS label
      FROM media_asset_usages u WHERE u.asset_id = ${assetId}::uuid LIMIT 20`).catch(() => [] as Row[]);
    return rows.map((r) => [String(r.entity_type), r.label ? `"${String(r.label)}"` : null, r.field ? `(${String(r.field)})` : null].filter(Boolean).join(' '));
  }
}
