import { Inject, Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AiContentService } from './ai-content.service';
import { AiJobService } from '../jobs/ai-job.service';

type Row = Record<string, unknown>;

export const SEO_STATE_FILTERS = [
  'all',
  'missing',
  'needs_attention',
  'ok',
  'never_generated',
  'draft_pending',
  'generating',
  'stale',
] as const;
export type SeoStateFilter = (typeof SEO_STATE_FILTERS)[number];

export const SEO_SORTS = ['name', 'updated', 'last_generated', 'worst_first'] as const;
export type SeoSort = (typeof SEO_SORTS)[number];

export interface SeoCatalogFilters {
  q?: string;
  categoryId?: string;
  brandId?: string;
  productStatus?: 'published' | 'draft' | 'all';
  seo?: SeoStateFilter;
  sort?: SeoSort;
  page?: number;
  limit?: number;
}

const TITLE = { min: 30, max: 65 };
const DESC = { min: 70, max: 165 };
const STALE_DAYS = 90;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_IDS_PER_SELECTION = 1000;
export const MAX_BULK_PRODUCTS = 500;
const BULK_CHUNK = 25;

export type BulkMode = 'only_missing' | 'all';
export type SkipReason = 'not_found' | 'generation_in_progress' | 'draft_pending' | 'already_has_seo';
export interface SkippedProduct { id: string; name: string; reason: SkipReason; message: string }
const SKIP_MESSAGES: Record<SkipReason, string> = {
  not_found: 'Product not found or deleted',
  generation_in_progress: 'A generation job for this product is already queued or running',
  draft_pending: 'An AI draft is already waiting for review (review or reject it first)',
  already_has_seo: 'Already has a meta title and description (choose "Regenerate existing" to replace)',
};

/**
 * True while the product sits in a bulk SEO job that is queued or running. Jobs older than 2h are
 * ignored so an abandoned job cannot leave a product showing "generating" forever.
 */
const IN_FLIGHT = (productId: SQL) => sql`EXISTS (
  SELECT 1 FROM ai_jobs j, jsonb_array_elements(COALESCE(j.payload->'items', '[]'::jsonb)) it
  WHERE j.job_type = 'bulk_seo_product_meta' AND j.status IN ('pending','processing')
    AND j.created_at > NOW() - INTERVAL '2 hours' AND it->>'key' = ${productId}::text)`;

/** What to show for one metadata field, decided in SQL so filters and badges agree. */
function fieldState(col: SQL, min: number, max: number): SQL {
  return sql`CASE
    WHEN COALESCE(TRIM(${col}), '') = '' THEN 'missing'
    WHEN LENGTH(TRIM(${col})) < ${min} THEN 'too_short'
    WHEN LENGTH(TRIM(${col})) > ${max} THEN 'too_long'
    ELSE 'ok' END`;
}

/**
 * Catalogue listing for the Bulk AI SEO screen: every product with its current
 * SEO state, when AI last produced a draft for it, and whether a draft is
 * waiting for review. Read-only; all filter values are bound parameters or
 * checked against fixed lists (nothing user-supplied is interpolated as SQL).
 */
@Injectable()
export class SeoCatalogService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly content: AiContentService,
    private readonly jobs: AiJobService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  private async rows<T = Row>(query: SQL): Promise<T[]> {
    const res = (await this.db.execute(query)) as unknown as T[];
    return Array.isArray(res) ? res : [];
  }

  private aiMeta(alias: string) {
    // Latest AI activity for the two metadata fields of a product.
    const a = sql.raw(alias);
    return {
      last: sql`(SELECT MAX(g.created_at) FROM ai_generated_content g
                 WHERE g.entity_type = 'product' AND g.entity_id = ${a}.id
                   AND g.content_type IN ('meta_title','meta_description'))`,
      pending: sql`(SELECT COUNT(*)::int FROM ai_generated_content g
                    WHERE g.entity_type = 'product' AND g.entity_id = ${a}.id
                      AND g.content_type IN ('meta_title','meta_description') AND g.status = 'draft')`,
      approvedAt: sql`(SELECT MAX(g.approved_at) FROM ai_generated_content g
                       WHERE g.entity_type = 'product' AND g.entity_id = ${a}.id
                         AND g.content_type IN ('meta_title','meta_description') AND g.status = 'approved')`,
    };
  }

  private where(f: SeoCatalogFilters): SQL {
    const parts: SQL[] = [sql`p.deleted_at IS NULL`];
    const status = f.productStatus ?? 'published';
    if (status !== 'all') parts.push(sql`p.status = ${status}`);
    const q = f.q?.trim();
    if (q) {
      const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      parts.push(sql`(p.name ILIKE ${like} OR p.slug ILIKE ${like})`);
    }
    if (f.categoryId && UUID_RE.test(f.categoryId)) parts.push(sql`p.category_id = ${f.categoryId}`);
    if (f.brandId && UUID_RE.test(f.brandId)) parts.push(sql`p.brand_id = ${f.brandId}`);

    const ai = this.aiMeta('p');
    const t = fieldState(sql`p.meta_title`, TITLE.min, TITLE.max);
    const d = fieldState(sql`p.meta_description`, DESC.min, DESC.max);
    switch (f.seo) {
      case 'missing':
        parts.push(sql`(${t} = 'missing' OR ${d} = 'missing')`);
        break;
      case 'needs_attention':
        parts.push(sql`(${t} <> 'ok' OR ${d} <> 'ok')`);
        break;
      case 'ok':
        parts.push(sql`(${t} = 'ok' AND ${d} = 'ok')`);
        break;
      case 'never_generated':
        parts.push(sql`${ai.last} IS NULL`);
        break;
      case 'draft_pending':
        parts.push(sql`${ai.pending} > 0`);
        break;
      case 'generating':
        parts.push(IN_FLIGHT(sql`p.id`));
        break;
      case 'stale':
        parts.push(
          sql`(${ai.last} IS NULL OR ${ai.last} < NOW() - (${STALE_DAYS} || ' days')::interval)`,
        );
        break;
      default:
        break;
    }
    return sql.join(parts, sql` AND `);
  }

  private orderBy(sort: SeoSort | undefined): SQL {
    const ai = this.aiMeta('p');
    switch (sort) {
      case 'updated':
        return sql`p.updated_at DESC`;
      case 'last_generated':
        return sql`${ai.last} ASC NULLS FIRST, p.name ASC`;
      case 'worst_first':
        return sql`(CASE WHEN COALESCE(TRIM(p.meta_title),'') = '' THEN 0 ELSE 1 END
                  + CASE WHEN COALESCE(TRIM(p.meta_description),'') = '' THEN 0 ELSE 1 END) ASC,
                  p.name ASC`;
      default:
        return sql`p.name ASC`;
    }
  }

  async listProducts(f: SeoCatalogFilters, withFacets = false) {
    const page = Math.max(1, Math.floor(f.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.floor(f.limit ?? 25)));
    const ai = this.aiMeta('p');
    const where = this.where(f);

    const [{ total } = { total: 0 }] = await this.rows<{ total: number }>(
      sql`SELECT COUNT(*)::int AS total FROM products p WHERE ${where}`,
    );

    const items = await this.rows<Row>(sql`
      SELECT p.id, p.name, p.slug, p.status, p.updated_at,
             c.id AS category_id, c.name AS category, b.id AS brand_id, b.name AS brand,
             p.meta_title, p.meta_description,
             ${fieldState(sql`p.meta_title`, TITLE.min, TITLE.max)} AS title_state,
             ${fieldState(sql`p.meta_description`, DESC.min, DESC.max)} AS description_state,
             LENGTH(TRIM(COALESCE(p.meta_title, ''))) AS title_len,
             LENGTH(TRIM(COALESCE(p.meta_description, ''))) AS description_len,
             ${ai.last} AS last_generated_at,
             ${ai.approvedAt} AS last_approved_at,
             ${ai.pending} AS pending_drafts
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN brands b ON b.id = p.brand_id
      WHERE ${where}
      ORDER BY ${this.orderBy(f.sort)}
      LIMIT ${limit} OFFSET ${(page - 1) * limit}`);

    // Live generation state for just the products on this page (survives refresh, visible to the whole team).
    const pageIds = items.map((r) => String(r.id));
    const generating = new Set<string>();
    const failed = new Map<string, { error: string; at: string }>();
    if (pageIds.length) {
      const idList = sql.join(pageIds.map((i) => sql`${i}`), sql`, `);
      for (const r of await this.rows<Row>(sql`
        SELECT DISTINCT it->>'key' AS id FROM ai_jobs j,
          jsonb_array_elements(COALESCE(j.payload->'items', '[]'::jsonb)) it
        WHERE j.job_type = 'bulk_seo_product_meta' AND j.status IN ('pending','processing')
          AND j.created_at > NOW() - INTERVAL '2 hours' AND it->>'key' IN (${idList})`)) {
        generating.add(String(r.id));
      }
      for (const r of await this.rows<Row>(sql`
        SELECT it->>'key' AS id, LEFT(it->>'error', 300) AS error, j.completed_at
        FROM ai_jobs j, jsonb_array_elements(COALESCE(j.result->'outputs', '[]'::jsonb)) it
        WHERE j.job_type = 'bulk_seo_product_meta' AND j.completed_at > NOW() - INTERVAL '24 hours'
          AND (it->>'ok') = 'false' AND it->>'key' IN (${idList})
        ORDER BY j.completed_at DESC`)) {
        if (!failed.has(String(r.id))) failed.set(String(r.id), { error: String(r.error ?? 'Failed'), at: String(r.completed_at) });
      }
    }

    /**
     * generating: queued/running now. draft_ready: a draft waits for review (also covers a product
     * whose job is still running but already produced its draft). failed: the latest run failed in
     * the last 24h and nothing newer succeeded. approved: a draft was approved and is live.
     */
    const stateOf = (r: Row) => {
      const id = String(r.id);
      if (Number(r.pending_drafts ?? 0) > 0) return { state: 'draft_ready', error: null };
      if (generating.has(id)) return { state: 'generating', error: null };
      const f = failed.get(id);
      const last = r.last_generated_at ? new Date(String(r.last_generated_at)).getTime() : 0;
      if (f && last < new Date(f.at).getTime()) return { state: 'failed', error: f.error };
      if (r.last_approved_at) return { state: 'approved', error: null };
      return { state: r.last_generated_at ? 'generated' : 'never', error: null };
    };

    const result: Record<string, unknown> = {
      items: items.map((r) => ({
        generationState: stateOf(r).state,
        generationError: stateOf(r).error,
        id: r.id,
        name: r.name,
        slug: r.slug,
        status: r.status,
        category: r.category ? String(r.category).trim() : null,
        categoryId: r.category_id ?? null,
        brand: r.brand ? String(r.brand).trim() : null,
        metaTitle: r.meta_title ?? null,
        metaDescription: r.meta_description ?? null,
        titleState: r.title_state,
        descriptionState: r.description_state,
        titleLength: Number(r.title_len ?? 0),
        descriptionLength: Number(r.description_len ?? 0),
        lastGeneratedAt: r.last_generated_at ?? null,
        lastApprovedAt: r.last_approved_at ?? null,
        pendingDrafts: Number(r.pending_drafts ?? 0),
        updatedAt: r.updated_at,
      })),
      total: Number(total),
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(Number(total) / limit)),
    };

    if (withFacets) {
      const base = sql`p.deleted_at IS NULL AND p.status = ${f.productStatus && f.productStatus !== 'all' ? f.productStatus : 'published'}`;
      result.facets = {
        categories: (
          await this.rows<Row>(sql`
            SELECT c.id, TRIM(c.name) AS name, COUNT(p.id)::int AS count
            FROM products p JOIN categories c ON c.id = p.category_id
            WHERE ${base} GROUP BY c.id, c.name ORDER BY TRIM(c.name)`)
        ).map((r) => ({ id: r.id, name: r.name, count: Number(r.count) })),
        brands: (
          await this.rows<Row>(sql`
            SELECT b.id, TRIM(b.name) AS name, COUNT(p.id)::int AS count
            FROM products p JOIN brands b ON b.id = p.brand_id
            WHERE ${base} GROUP BY b.id, b.name ORDER BY TRIM(b.name)`)
        ).map((r) => ({ id: r.id, name: r.name, count: Number(r.count) })),
        generating: Number(
          (
            await this.rows<Row>(sql`
              SELECT COUNT(DISTINCT it->>'key')::int AS n FROM ai_jobs j,
                jsonb_array_elements(COALESCE(j.payload->'items', '[]'::jsonb)) it
              WHERE j.job_type = 'bulk_seo_product_meta' AND j.status IN ('pending','processing')
                AND j.created_at > NOW() - INTERVAL '2 hours'`)
          )[0]?.n ?? 0,
        ),
        summary: (
          await this.rows<Row>(sql`
            SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE COALESCE(TRIM(p.meta_title),'') = '' OR COALESCE(TRIM(p.meta_description),'') = '')::int AS missing,
              COUNT(*) FILTER (WHERE ${this.aiMeta('p').last} IS NULL)::int AS never_generated,
              COUNT(*) FILTER (WHERE ${this.aiMeta('p').pending} > 0)::int AS draft_pending
            FROM products p WHERE ${base}`)
        ).map((r) => ({
          total: Number(r.total),
          missing: Number(r.missing),
          neverGenerated: Number(r.never_generated),
          draftPending: Number(r.draft_pending),
        }))[0],
      };
    }
    return result;
  }

  /** IDs of everything matching the filters (for "select all N matching"), capped. */
  async matchingIds(f: SeoCatalogFilters) {
    const rows = await this.rows<{ id: string }>(sql`
      SELECT p.id FROM products p WHERE ${this.where(f)}
      ORDER BY ${this.orderBy(f.sort)} LIMIT ${MAX_IDS_PER_SELECTION + 1}`);
    const truncated = rows.length > MAX_IDS_PER_SELECTION;
    return { ids: rows.slice(0, MAX_IDS_PER_SELECTION).map((r) => r.id), truncated, cap: MAX_IDS_PER_SELECTION };
  }

  /**
   * Latest pending draft per product and field, beside the value currently live,
   * so a reviewer sees exactly what would change.
   */
  async listDrafts(opts: { page?: number; limit?: number; q?: string }) {
    const page = Math.max(1, Math.floor(opts.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.floor(opts.limit ?? 25)));
    const q = opts.q?.trim();
    const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const cond = like ? sql`AND (p.name ILIKE ${like} OR p.slug ILIKE ${like})` : sql``;

    // Newest undecided draft per product and field; older ones are superseded on approval.
    const latest = sql`
      SELECT DISTINCT ON (g.entity_id, g.content_type)
             g.id, g.entity_id, g.content_type, g.content, g.model, g.created_at
      FROM ai_generated_content g
      WHERE g.entity_type = 'product' AND g.status = 'draft'
        AND g.content_type IN ('meta_title','meta_description')
      ORDER BY g.entity_id, g.content_type, g.created_at DESC`;

    // One review row per PRODUCT (title and description together), paginated by product.
    const [{ total } = { total: 0 }] = await this.rows<{ total: number }>(sql`
      SELECT COUNT(DISTINCT d.entity_id)::int AS total FROM (${latest}) d
      JOIN products p ON p.id = d.entity_id WHERE p.deleted_at IS NULL ${cond}`);

    const pageRows = await this.rows<Row>(sql`
      SELECT d.entity_id, MAX(d.created_at) AS newest
      FROM (${latest}) d JOIN products p ON p.id = d.entity_id
      WHERE p.deleted_at IS NULL ${cond}
      GROUP BY d.entity_id ORDER BY newest DESC
      LIMIT ${limit} OFFSET ${(page - 1) * limit}`);
    const ids = pageRows.map((r) => String(r.entity_id));
    if (!ids.length) {
      return { items: [], total: Number(total), page, limit, totalPages: Math.max(1, Math.ceil(Number(total) / limit)) };
    }

    const idList = sql.join(ids.map((i) => sql`${i}`), sql`, `);
    const rows = await this.rows<Row>(sql`
      SELECT d.id, d.entity_id, d.content_type, d.content, d.model, d.created_at,
             p.name, p.slug, p.status, p.updated_at AS product_updated_at,
             CASE d.content_type WHEN 'meta_title' THEN p.meta_title ELSE p.meta_description END AS current_value
      FROM (${latest}) d JOIN products p ON p.id = d.entity_id
      WHERE d.entity_id IN (${idList})`);

    type DraftField = { id: string; proposed: string; current: string | null; model: string | null; createdAt: unknown };
    const byProduct = new Map<string, {
      productId: string; productName: unknown; productSlug: unknown; productStatus: unknown;
      productChangedAfterDraft: boolean; title?: DraftField; description?: DraftField;
    }>();
    for (const r of rows) {
      const key = String(r.entity_id);
      const entry = byProduct.get(key) ?? {
        productId: key, productName: r.name, productSlug: r.slug, productStatus: r.status,
        productChangedAfterDraft: false,
      };
      const field: DraftField = {
        id: String(r.id), proposed: String(r.content), current: (r.current_value as string | null) ?? null,
        model: (r.model as string | null) ?? null, createdAt: r.created_at,
      };
      if (r.content_type === 'meta_title') entry.title = field;
      else entry.description = field;
      // Heuristic: any edit to the product after a draft was written. Reviewers should compare
      // "Live now"; it does not prove the SEO fields themselves changed.
      if (new Date(String(r.product_updated_at)).getTime() > new Date(String(r.created_at)).getTime()) {
        entry.productChangedAfterDraft = true;
      }
      byProduct.set(key, entry);
    }

    return {
      items: ids.map((id) => byProduct.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x)),
      total: Number(total),
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(Number(total) / limit)),
    };
  }

  /** Apply (or discard) many drafts; one bad id never aborts the rest. */
  async reviewDrafts(ids: string[], action: 'approve' | 'reject', adminUserId: string, reason?: string) {
    const unique = [...new Set(ids)].slice(0, 200);
    const results: Array<{ id: string; ok: boolean; error?: string }> = [];
    for (const id of unique) {
      try {
        if (action === 'approve') await this.content.approve(id, adminUserId);
        else await this.content.reject(id, adminUserId, reason);
        results.push({ id, ok: true });
      } catch (err) {
        results.push({ id, ok: false, error: err instanceof Error ? err.message : 'Failed' });
      }
    }
    return {
      action,
      requested: unique.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok),
    };
  }

  /**
   * Decide, on the server, which of the chosen products may be generated and why the rest are
   * skipped. The UI shows this before confirming and startBulk() re-runs it, so a stale or
   * hand-crafted request cannot bypass the rules.
   */
  async planBulk(productIds: string[], mode: BulkMode) {
    const ids = [...new Set(productIds.filter((i) => UUID_RE.test(i)))].slice(0, MAX_BULK_PRODUCTS);
    if (!ids.length) return { mode, requested: 0, eligible: [] as string[], skipped: [] as SkippedProduct[] };
    const idList = sql.join(ids.map((i) => sql`${i}`), sql`, `);
    const rows = await this.rows<Row>(sql`
      SELECT p.id, p.name, p.deleted_at, p.meta_title, p.meta_description,
        EXISTS (SELECT 1 FROM ai_generated_content g
                WHERE g.entity_type = 'product' AND g.entity_id = p.id
                  AND g.content_type IN ('meta_title','meta_description') AND g.status = 'draft') AS has_pending,
        EXISTS (SELECT 1 FROM ai_jobs j, jsonb_array_elements(COALESCE(j.payload->'items', '[]'::jsonb)) it
                WHERE j.job_type = 'bulk_seo_product_meta' AND j.status IN ('pending','processing')
                  AND it->>'key' = p.id::text) AS in_flight
      FROM products p WHERE p.id IN (${idList})`);
    const byId = new Map(rows.map((r) => [String(r.id), r]));
    const eligible: string[] = [];
    const skipped: SkippedProduct[] = [];
    for (const id of ids) {
      const r = byId.get(id);
      const name = r ? String(r.name) : id;
      const skip = (reason: SkipReason) => skipped.push({ id, name, reason, message: SKIP_MESSAGES[reason] });
      if (!r || r.deleted_at) skip('not_found');
      else if (r.in_flight) skip('generation_in_progress');
      else if (r.has_pending) skip('draft_pending');
      else if (
        mode === 'only_missing' &&
        String(r.meta_title ?? '').trim() !== '' &&
        String(r.meta_description ?? '').trim() !== ''
      )
        skip('already_has_seo');
      else eligible.push(id);
    }
    return { mode, requested: ids.length, eligible, skipped };
  }

  /** Re-plans, then queues the eligible products as bounded jobs through the existing AI job queue. */
  async startBulk(productIds: string[], mode: BulkMode, adminUserId: string) {
    const plan = await this.planBulk(productIds, mode);
    const jobIds: string[] = [];
    for (let i = 0; i < plan.eligible.length; i += BULK_CHUNK) {
      const chunk = plan.eligible.slice(i, i + BULK_CHUNK);
      const job = await this.jobs.enqueue({
        jobType: 'bulk_seo_product_meta',
        module: 'seo',
        feature: 'product_meta_bulk',
        userId: adminUserId,
        metadata: { fields: ['meta_title', 'meta_description'], mode },
        items: chunk.map((productId) => ({ key: productId, variables: { productId } })),
      });
      jobIds.push(String((job as { id: string }).id));
    }
    return { ...plan, queued: plan.eligible.length, jobIds };
  }
}
