import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import {
  SCORE_CHECKS,
  scoreProduct,
  summarise,
  type ProductSeoFacts,
  type ProductSeoScore,
  type ScoreBand,
  type ScoreSummary,
} from './product-seo-score';

type Row = Record<string, unknown>;

const CACHE_MS = 5 * 60 * 1000;

export interface ProductQualityQuery {
  page?: number;
  limit?: number;
  band?: ScoreBand;
  /** A check key from SCORE_CHECKS: list only products failing it. */
  missing?: string;
  q?: string;
}

/**
 * Scores every published product from stored data in one query. Read-only.
 * The result is held for five minutes: the admin page filters and pages
 * through it without re-reading the catalogue each time.
 */
@Injectable()
export class ProductSeoScoreService {
  private readonly logger = new Logger(ProductSeoScoreService.name);
  private cache: { at: number; scores: ProductSeoScore[] } | null = null;
  private loading: Promise<ProductSeoScore[]> | null = null;

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  async list(query: ProductQualityQuery = {}): Promise<{
    generatedAt: string;
    summary: ScoreSummary;
    total: number;
    page: number;
    limit: number;
    items: ProductSeoScore[];
  }> {
    const scores = await this.all();
    const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);
    const page = Math.max(Number(query.page) || 1, 1);
    const missing = query.missing && SCORE_CHECKS.some((c) => c.key === query.missing) ? query.missing : undefined;
    const q = query.q?.trim().toLowerCase();

    const filtered = scores.filter(
      (s) =>
        (!query.band || s.band === query.band) &&
        (!missing || s.failed.some((f) => f.key === missing)) &&
        (!q || s.name.toLowerCase().includes(q) || s.slug.includes(q)),
    );

    return {
      generatedAt: new Date(this.cache?.at ?? Date.now()).toISOString(),
      summary: summarise(scores),
      total: filtered.length,
      page,
      limit,
      items: filtered.slice((page - 1) * limit, page * limit),
    };
  }

  /** Every score, worst first. */
  async all(force = false): Promise<ProductSeoScore[]> {
    if (!force && this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.scores;
    if (!this.loading) {
      this.loading = this.load()
        .then((scores) => {
          this.cache = { at: Date.now(), scores };
          return scores;
        })
        .finally(() => {
          this.loading = null;
        });
    }
    return this.loading;
  }

  private async load(): Promise<ProductSeoScore[]> {
    const rows = (await this.drizzle.db.execute(sql`
      WITH live AS (
        SELECT p.id, p.name, p.slug, p.brand_id, p.category_id, p.subcategory_id,
               p.age_min, p.age_max, p.base_price,
               regexp_replace(regexp_replace(COALESCE(p.description, ''), '<[^>]+>', ' ', 'g'), '\\s+', ' ', 'g') AS description_text,
               COALESCE(p.short_description, '') AS short_description,
               COALESCE(NULLIF(TRIM(ps.meta_title), ''), p.meta_title, '') AS meta_title,
               COALESCE(NULLIF(TRIM(ps.meta_description), ''), p.meta_description, '') AS meta_description
        FROM products p
        LEFT JOIN product_seo ps ON ps.product_id = p.id
        WHERE p.status = 'published' AND p.deleted_at IS NULL
      ),
      v AS (
        SELECT pv.product_id,
               BOOL_OR(COALESCE(TRIM(pv.barcode), '') <> '' OR COALESCE(TRIM(pv.mpn), '') <> '') AS has_identifier,
               BOOL_OR(COALESCE(pv.weight_grams, 0) > 0) AS has_weight,
               BOOL_OR(COALESCE(pv.length_cm, 0) > 0 AND COALESCE(pv.width_cm, 0) > 0 AND COALESCE(pv.height_cm, 0) > 0) AS has_dimensions,
               BOOL_OR(pv.is_active) AS has_active,
               BOOL_OR(pv.price > 0) AS has_price
        FROM product_variants pv GROUP BY pv.product_id
      ),
      m AS (
        SELECT pm.product_id,
               COUNT(*)::int AS images,
               COUNT(*) FILTER (WHERE COALESCE(TRIM(ma.alt_text), '') <> '')::int AS with_alt
        FROM product_media pm JOIN media_assets ma ON ma.id = pm.asset_id
        WHERE pm.role <> 'video' GROUP BY pm.product_id
      ),
      c AS (
        SELECT pc.product_id, COUNT(*)::int AS sections
        FROM product_content pc
        WHERE jsonb_typeof(pc.items) = 'array' AND jsonb_array_length(pc.items) > 0
        GROUP BY pc.product_id
      ),
      cm AS (
        SELECT product_id, BOOL_OR(COALESCE(TRIM(manufacturer), '') <> '') AS has_manufacturer
        FROM product_compliance GROUP BY product_id
      ),
      dd AS (
        SELECT LOWER(TRIM(description_text)) AS k, COUNT(*)::int AS n FROM live
        WHERE LENGTH(TRIM(description_text)) > 0 GROUP BY 1 HAVING COUNT(*) > 1
      ),
      td AS (
        SELECT LOWER(TRIM(meta_title)) AS k, COUNT(*)::int AS n FROM live
        WHERE LENGTH(TRIM(meta_title)) > 0 GROUP BY 1 HAVING COUNT(*) > 1
      )
      SELECT live.id, live.name, live.slug, b.name AS brand_name,
             live.category_id IS NOT NULL AS has_category,
             live.subcategory_id IS NOT NULL AS has_subcategory,
             (live.age_min IS NOT NULL OR live.age_max IS NOT NULL) AS has_age,
             COALESCE(v.has_identifier, false) AS has_identifier,
             COALESCE(v.has_weight, false) AS has_weight,
             COALESCE(v.has_dimensions, false) AS has_dimensions,
             COALESCE(cm.has_manufacturer, false) AS has_manufacturer,
             COALESCE(c.sections, 0) AS sections,
             COALESCE(m.images, 0) AS images,
             COALESCE(m.with_alt, 0) AS with_alt,
             LENGTH(TRIM(live.description_text)) AS description_chars,
             LENGTH(TRIM(live.short_description)) AS short_chars,
             COALESCE(dd.n - 1, 0) AS description_duplicates,
             LENGTH(TRIM(live.meta_title)) AS meta_title_chars,
             LENGTH(TRIM(live.meta_description)) AS meta_description_chars,
             COALESCE(td.n - 1, 0) AS meta_title_duplicates,
             (COALESCE(v.has_price, false) OR live.base_price > 0) AS has_price,
             COALESCE(v.has_active, false) AS has_active
      FROM live
      LEFT JOIN brands b ON b.id = live.brand_id
      LEFT JOIN v ON v.product_id = live.id
      LEFT JOIN m ON m.product_id = live.id
      LEFT JOIN c ON c.product_id = live.id
      LEFT JOIN cm ON cm.product_id = live.id
      LEFT JOIN dd ON dd.k = LOWER(TRIM(live.description_text))
      LEFT JOIN td ON td.k = LOWER(TRIM(live.meta_title))
    `)) as unknown as Row[];

    const list = Array.isArray(rows) ? rows : [];
    const scores = list.map((r) => scoreProduct(toFacts(r)));
    scores.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
    this.logger.debug(`Scored ${scores.length} products`);
    return scores;
  }
}

const bool = (v: unknown) => v === true || v === 't' || v === 'true' || v === 1;
const num = (v: unknown) => Number(v ?? 0) || 0;

export function toFacts(r: Row): ProductSeoFacts {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    slug: String(r.slug ?? ''),
    brandName: r.brand_name ? String(r.brand_name) : null,
    hasCategory: bool(r.has_category),
    hasSubcategory: bool(r.has_subcategory),
    hasAge: bool(r.has_age),
    hasIdentifier: bool(r.has_identifier),
    hasWeight: bool(r.has_weight),
    hasDimensions: bool(r.has_dimensions),
    hasManufacturer: bool(r.has_manufacturer),
    contentSections: num(r.sections),
    imageCount: num(r.images),
    imagesWithAlt: num(r.with_alt),
    descriptionChars: num(r.description_chars),
    shortDescriptionChars: num(r.short_chars),
    descriptionDuplicates: num(r.description_duplicates),
    metaTitleChars: num(r.meta_title_chars),
    metaDescriptionChars: num(r.meta_description_chars),
    metaTitleDuplicates: num(r.meta_title_duplicates),
    hasPrice: bool(r.has_price),
    hasActiveVariant: bool(r.has_active),
  };
}
