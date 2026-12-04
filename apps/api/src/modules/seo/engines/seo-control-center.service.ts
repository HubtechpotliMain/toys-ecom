import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';

export type FindingSeverity = 'critical' | 'warning' | 'info';
export type FindingCategory = 'metadata' | 'content' | 'images' | 'facts' | 'categories' | 'ai' | 'jobs';

export interface FindingSample {
  id?: string;
  name: string;
  slug?: string;
  detail?: string;
}

/** One actionable, evidence-backed observation. `verification` says how it was checked. */
export interface SeoFinding {
  id: string;
  severity: FindingSeverity;
  category: FindingCategory;
  title: string;
  count: number;
  evidence: string;
  action: string;
  /** Admin route that lets the user act on it. */
  link: string;
  /** database = read from stored records; it is NOT a crawl or an indexing check. */
  verification: 'database';
  samples: FindingSample[];
}

type Row = Record<string, unknown>;

/** Everything the pure rules below need — gathered by SQL, trivially mockable. */
export interface SeoCheckInputs {
  publishedProducts: number;
  noTitle: number;
  noDescription: number;
  titleTooLong: number;
  titleTooShort: number;
  descTooLong: number;
  descTooShort: number;
  thinContent: number;
  stubText: number;
  duplicateTitleGroups: number;
  duplicateDescriptionGroups: number;
  imagesChecked: number;
  imagesEmptyAlt: number;
  duplicateAltGroups: number;
  samples: Record<string, FindingSample[]>;
  ai: {
    enabled: boolean;
    liveProviders: string[];
    success30d: number;
    error30d: number;
    quotaErrors30d: number;
    /** Quota errors whose provider message names the free tier. */
    freeTierQuotaErrors30d: number;
    quotaErrors24h: number;
    lastQuotaErrorAt: string | null;
    tokens30d: number;
    cost30d: number;
    topErrors: Array<{ error: string; count: number }>;
  };
  jobs: { stuckPending: number; failed: number; pending: number };
  /**
   * Catalogue facts that search and Merchant Center read. Optional, and every
   * member is null when its query could not run, so a missing table or column
   * never hides the findings above.
   */
  facts?: CatalogueFactInputs;
}

export interface CatalogueFactInputs {
  /** Published products with neither age_min nor age_max. */
  noAge: number | null;
  /** Published products with no brand or a placeholder brand such as "Generic". */
  placeholderBrand: number | null;
  /** Published products where no variant carries a barcode (GTIN) or MPN. */
  noIdentifier: number | null;
  /** Published products with fewer than three gallery images. */
  fewImages: number | null;
  /** Gallery images (product_media -> media_assets) and how many have no alt text. */
  galleryImages: number | null;
  galleryImagesEmptyAlt: number | null;
  /** Active categories, and how many have no description / no meta description. */
  categories: number | null;
  categoriesNoDescription: number | null;
  categoriesNoMetaDescription: number | null;
}

/** Brand names that are placeholders, not brands. Mirrors apps/web/lib/brand.ts. */
export const PLACEHOLDER_BRAND_NAMES = ['generic', 'unbranded', 'no brand', 'nobrand', 'none', 'n/a'];

const TITLE = { min: 30, max: 65 };
const DESC = { min: 70, max: 165 };

function finding(f: Omit<SeoFinding, 'verification'>): SeoFinding {
  return { ...f, verification: 'database' };
}

/** Pure, deterministic rules. AI is deliberately not involved in any of these. */
export function buildSeoFindings(i: SeoCheckInputs): SeoFinding[] {
  const out: SeoFinding[] = [];
  const s = (key: string) => i.samples[key] ?? [];
  const pct = (n: number) =>
    i.publishedProducts ? `${n} of ${i.publishedProducts} published products` : `${n} products`;

  if (i.noTitle > 0)
    out.push(finding({
      id: 'missing-meta-title', severity: 'critical', category: 'metadata',
      title: 'Published products without a meta title', count: i.noTitle,
      evidence: pct(i.noTitle), action: 'Generate or write a meta title, then approve it.',
      link: '/products', samples: s('noTitle'),
    }));
  if (i.noDescription > 0)
    out.push(finding({
      id: 'missing-meta-description', severity: 'critical', category: 'metadata',
      title: 'Published products without a meta description', count: i.noDescription,
      evidence: pct(i.noDescription), action: 'Generate or write a meta description, then approve it.',
      link: '/products', samples: s('noDescription'),
    }));
  if (i.stubText > 0)
    out.push(finding({
      id: 'stub-placeholder-seo', severity: 'critical', category: 'metadata',
      title: 'Placeholder ("Stub") SEO text is stored', count: i.stubText,
      evidence: `${i.stubText} products contain the stub provider's placeholder text`,
      action: 'Regenerate with a live provider.', link: '/products', samples: s('stubText'),
    }));
  if (i.duplicateTitleGroups > 0)
    out.push(finding({
      id: 'duplicate-meta-title', severity: 'warning', category: 'metadata',
      title: 'Identical meta titles on several products', count: i.duplicateTitleGroups,
      evidence: `${i.duplicateTitleGroups} title values are shared by more than one published product`,
      action: 'Make each title specific to its product.', link: '/products', samples: s('duplicateTitles'),
    }));
  if (i.duplicateDescriptionGroups > 0)
    out.push(finding({
      id: 'duplicate-meta-description', severity: 'warning', category: 'metadata',
      title: 'Identical meta descriptions on several products', count: i.duplicateDescriptionGroups,
      evidence: `${i.duplicateDescriptionGroups} description values are shared by more than one published product`,
      action: 'Rewrite so each description reflects its own product.', link: '/products',
      samples: s('duplicateDescriptions'),
    }));
  if (i.titleTooLong + i.titleTooShort > 0)
    out.push(finding({
      id: 'meta-title-length', severity: 'warning', category: 'metadata',
      title: `Meta titles outside ${TITLE.min}-${TITLE.max} characters`, count: i.titleTooLong + i.titleTooShort,
      evidence: `${i.titleTooLong} too long, ${i.titleTooShort} too short (stored value, before any brand suffix)`,
      action: 'Shorten or expand the stored title.', link: '/products', samples: s('titleLength'),
    }));
  if (i.descTooLong + i.descTooShort > 0)
    out.push(finding({
      id: 'meta-description-length', severity: 'warning', category: 'metadata',
      title: `Meta descriptions outside ${DESC.min}-${DESC.max} characters`, count: i.descTooLong + i.descTooShort,
      evidence: `${i.descTooLong} too long, ${i.descTooShort} too short`,
      action: 'Trim or expand the stored description.', link: '/products', samples: s('descLength'),
    }));
  if (i.thinContent > 0)
    out.push(finding({
      id: 'thin-product-description', severity: 'warning', category: 'content',
      title: 'Product descriptions under 120 characters', count: i.thinContent,
      evidence: pct(i.thinContent), action: 'Add verified product details; do not pad with generic text.',
      link: '/products', samples: s('thin'),
    }));
  if (i.imagesEmptyAlt > 0)
    out.push(finding({
      id: 'image-alt-missing', severity: 'warning', category: 'images',
      title: 'Product images without alt text', count: i.imagesEmptyAlt,
      evidence: `${i.imagesEmptyAlt} of ${i.imagesChecked} rows in product_images (gallery media stored elsewhere is not covered)`,
      action: 'Run image-aware alt-text generation and approve the drafts.', link: '/products', samples: s('emptyAlt'),
    }));
  if (i.duplicateAltGroups > 0)
    out.push(finding({
      id: 'image-alt-duplicate', severity: 'info', category: 'images',
      title: 'Same alt text reused within one product', count: i.duplicateAltGroups,
      evidence: `${i.duplicateAltGroups} products repeat an identical alt value`,
      action: 'Describe each image individually.', link: '/products', samples: s('dupAlt'),
    }));

  // ── Catalogue facts (search listings and Merchant Center read these) ──
  const facts = i.facts;
  if (facts?.galleryImagesEmptyAlt)
    out.push(finding({
      id: 'gallery-alt-missing', severity: 'warning', category: 'images',
      title: 'Gallery images without alt text', count: facts.galleryImagesEmptyAlt,
      evidence: `${facts.galleryImagesEmptyAlt} of ${facts.galleryImages ?? '?'} gallery images on published products have no alt text; the storefront falls back to the product name`,
      action: 'Run image-aware alt-text generation and approve the drafts. Alt text must describe what the image shows.',
      link: '/products', samples: s('galleryEmptyAlt'),
    }));
  if (facts?.noAge)
    out.push(finding({
      id: 'product-age-missing', severity: 'warning', category: 'facts',
      title: 'Published products without an age range', count: facts.noAge,
      evidence: `${pct(facts.noAge)} have no age range, so they are missing from age pages and carry no audience in structured data`,
      action: 'Enter the age printed on the packaging. Do not guess it.', link: '/products', samples: s('noAge'),
    }));
  if (facts?.placeholderBrand)
    out.push(finding({
      id: 'product-brand-placeholder', severity: 'warning', category: 'facts',
      title: 'Published products with no real brand', count: facts.placeholderBrand,
      evidence: `${pct(facts.placeholderBrand)} have no brand or a placeholder such as "Generic"; no brand is sent to Google for them`,
      action: 'Set the manufacturer brand where the packaging shows one.', link: '/products', samples: s('placeholderBrand'),
    }));
  if (facts?.noIdentifier)
    out.push(finding({
      id: 'product-identifier-missing', severity: 'info', category: 'facts',
      title: 'Published products without a GTIN or MPN', count: facts.noIdentifier,
      evidence: `${pct(facts.noIdentifier)} have no barcode (GTIN) or MPN on any variant; the Merchant feed declares identifier_exists = no for them`,
      action: 'Scan the barcode from the box into the variant. Never invent an identifier.',
      link: '/products', samples: s('noIdentifier'),
    }));
  if (facts?.fewImages)
    out.push(finding({
      id: 'product-few-images', severity: 'info', category: 'images',
      title: 'Published products with fewer than three images', count: facts.fewImages,
      evidence: pct(facts.fewImages), action: 'Add more real photographs of the product.',
      link: '/products', samples: s('fewImages'),
    }));
  if (facts?.categoriesNoDescription)
    out.push(finding({
      id: 'category-description-missing', severity: 'warning', category: 'categories',
      title: 'Active categories without a description', count: facts.categoriesNoDescription,
      evidence: `${facts.categoriesNoDescription} of ${facts.categories ?? '?'} active categories have no description, so their pages carry no introduction`,
      action: 'Write a short, specific introduction for each category.', link: '/categories',
      samples: s('categoriesNoDescription'),
    }));
  if (facts?.categoriesNoMetaDescription)
    out.push(finding({
      id: 'category-meta-description-missing', severity: 'info', category: 'categories',
      title: 'Active categories without a meta description', count: facts.categoriesNoMetaDescription,
      evidence: `${facts.categoriesNoMetaDescription} of ${facts.categories ?? '?'} active categories use the generated fallback description`,
      action: 'Write a meta description that says what the category holds.', link: '/categories',
      samples: s('categoriesNoMetaDescription'),
    }));

  // ── AI health ──
  if (!i.ai.enabled)
    out.push(finding({
      id: 'ai-disabled', severity: 'info', category: 'ai', title: 'AI kill switch is on', count: 1,
      evidence: 'AI_ENABLED is false; every generation request is refused.',
      action: 'Unset AI_ENABLED (or set true) on the API service to re-enable.', link: '/ai', samples: [],
    }));
  else if (i.ai.liveProviders.length === 0)
    out.push(finding({
      id: 'ai-no-provider', severity: 'critical', category: 'ai', title: 'No live AI provider configured', count: 1,
      evidence: 'Neither OPENAI_API_KEY nor GEMINI_API_KEY is set on the API service.',
      action: 'Add a provider key in the API environment.', link: '/ai', samples: [],
    }));
  if (i.ai.quotaErrors30d > 0) {
    const free = i.ai.freeTierQuotaErrors30d > 0;
    out.push(finding({
      id: 'ai-quota-errors',
      // Still happening today is critical: generation is blocked right now.
      severity: i.ai.quotaErrors24h > 0 ? 'critical' : 'warning',
      category: 'ai', title: 'Provider quota errors in the last 30 days',
      count: i.ai.quotaErrors30d,
      evidence:
        `${i.ai.quotaErrors30d} of ${i.ai.error30d} failed requests were quota errors` +
        (free ? `; ${i.ai.freeTierQuotaErrors30d} named the provider FREE TIER daily limit` : '') +
        `; ${i.ai.quotaErrors24h} in the last 24h` +
        (i.ai.lastQuotaErrorAt ? `; last at ${i.ai.lastQuotaErrorAt}` : ''),
      action: free
        ? 'The API key is on the Gemini free tier (small per-model daily request cap). Enable billing for the Google project or use a paid key; the gateway now pauses the provider instead of retrying.'
        : 'Check provider billing and quota; retries cannot clear a quota error.',
      link: '/ai', samples: [],
    }));
  }

  // ── Jobs ──
  if (i.jobs.stuckPending > 0)
    out.push(finding({
      id: 'jobs-stuck-pending', severity: 'warning', category: 'jobs', title: 'AI jobs stuck in pending',
      count: i.jobs.stuckPending,
      evidence: `${i.jobs.stuckPending} jobs have been pending for over 5 minutes without starting`,
      action: 'Restart the API to run startup recovery, or cancel them.', link: '/ai/jobs', samples: [],
    }));

  const rank = { critical: 0, warning: 1, info: 2 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || b.count - a.count);
}

@Injectable()
export class SeoControlCenterService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  private async rows<T = Row>(query: ReturnType<typeof sql>): Promise<T[]> {
    const res = (await this.db.execute(query)) as unknown as T[];
    return Array.isArray(res) ? res : [];
  }

  private samples(rows: Row[], detail?: (r: Row) => string): FindingSample[] {
    return rows.map((r) => ({
      id: r.id ? String(r.id) : undefined,
      name: String(r.name ?? r.slug ?? ''),
      slug: r.slug ? String(r.slug) : undefined,
      detail: detail ? detail(r) : undefined,
    }));
  }

  /**
   * Catalogue-fact counts. Each query is independent and guarded: a table or
   * column missing in production (schema drift has happened here before)
   * yields null for that one figure instead of failing the whole dashboard.
   */
  private async catalogueFacts(): Promise<{ facts: CatalogueFactInputs; factSamples: Record<string, FindingSample[]> }> {
    const live = sql`p.status = 'published' AND p.deleted_at IS NULL`;
    const placeholders = sql.join(PLACEHOLDER_BRAND_NAMES.map((b) => sql`${b}`), sql`, `);
    const guard = async <T>(run: () => Promise<T>): Promise<T | null> => {
      try {
        return await run();
      } catch {
        return null;
      }
    };
    const count = (q: ReturnType<typeof sql>) =>
      guard(async () => Number((await this.rows<Row>(q))[0]?.n ?? 0));
    const sample = (q: ReturnType<typeof sql>) =>
      guard(async () => this.samples(await this.rows<Row>(q))).then((r) => r ?? []);

    const noAgeWhere = sql`${live} AND p.age_min IS NULL AND p.age_max IS NULL`;
    const brandWhere = sql`${live} AND (p.brand_id IS NULL OR EXISTS (
      SELECT 1 FROM brands b WHERE b.id = p.brand_id AND LOWER(TRIM(b.name)) IN (${placeholders})))`;
    const identifierWhere = sql`${live} AND NOT EXISTS (
      SELECT 1 FROM product_variants v WHERE v.product_id = p.id
        AND (COALESCE(TRIM(v.barcode),'') <> '' OR COALESCE(TRIM(v.mpn),'') <> ''))`;
    const fewImagesWhere = sql`${live} AND (
      SELECT COUNT(*) FROM product_media pm WHERE pm.product_id = p.id AND pm.role <> 'video') < 3`;

    const [noAge, placeholderBrand, noIdentifier, fewImages, gallery, cats] = await Promise.all([
      count(sql`SELECT COUNT(*)::int AS n FROM products p WHERE ${noAgeWhere}`),
      count(sql`SELECT COUNT(*)::int AS n FROM products p WHERE ${brandWhere}`),
      count(sql`SELECT COUNT(*)::int AS n FROM products p WHERE ${identifierWhere}`),
      count(sql`SELECT COUNT(*)::int AS n FROM products p WHERE ${fewImagesWhere}`),
      guard(async () => (await this.rows<Row>(sql`
        SELECT COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE COALESCE(TRIM(ma.alt_text),'') = '')::int AS empty_alt
        FROM product_media pm
        JOIN products p ON p.id = pm.product_id
        JOIN media_assets ma ON ma.id = pm.asset_id
        WHERE ${live} AND pm.role <> 'video'`))[0] ?? null),
      guard(async () => (await this.rows<Row>(sql`
        SELECT COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE COALESCE(TRIM(description),'') = '')::int AS no_desc,
               COUNT(*) FILTER (WHERE COALESCE(TRIM(meta_description),'') = '')::int AS no_meta
        FROM categories WHERE is_active = true AND deleted_at IS NULL`))[0] ?? null),
    ]);

    const productSample = (where: ReturnType<typeof sql>) =>
      sample(sql`SELECT p.id, p.name, p.slug FROM products p WHERE ${where} ORDER BY p.updated_at DESC LIMIT 5`);
    const none: FindingSample[] = [];
    const [sNoAge, sBrand, sIdentifier, sFewImages, sGalleryAlt, sCatDesc, sCatMeta] = await Promise.all([
      noAge ? productSample(noAgeWhere) : none,
      placeholderBrand ? productSample(brandWhere) : none,
      noIdentifier ? productSample(identifierWhere) : none,
      fewImages ? productSample(fewImagesWhere) : none,
      gallery?.empty_alt
        ? sample(sql`
            SELECT DISTINCT p.id, p.name, p.slug FROM product_media pm
            JOIN products p ON p.id = pm.product_id
            JOIN media_assets ma ON ma.id = pm.asset_id
            WHERE ${live} AND pm.role <> 'video' AND COALESCE(TRIM(ma.alt_text),'') = '' LIMIT 5`)
        : none,
      cats?.no_desc
        ? sample(sql`SELECT id, name, slug FROM categories WHERE is_active = true AND deleted_at IS NULL AND COALESCE(TRIM(description),'') = '' ORDER BY name LIMIT 5`)
        : none,
      cats?.no_meta
        ? sample(sql`SELECT id, name, slug FROM categories WHERE is_active = true AND deleted_at IS NULL AND COALESCE(TRIM(meta_description),'') = '' ORDER BY name LIMIT 5`)
        : none,
    ]);

    const num = (v: unknown) => (v == null ? null : Number(v));
    return {
      facts: {
        noAge,
        placeholderBrand,
        noIdentifier,
        fewImages,
        galleryImages: num(gallery?.total),
        galleryImagesEmptyAlt: num(gallery?.empty_alt),
        categories: num(cats?.total),
        categoriesNoDescription: num(cats?.no_desc),
        categoriesNoMetaDescription: num(cats?.no_meta),
      },
      factSamples: {
        noAge: sNoAge,
        placeholderBrand: sBrand,
        noIdentifier: sIdentifier,
        fewImages: sFewImages,
        galleryEmptyAlt: sGalleryAlt,
        categoriesNoDescription: sCatDesc,
        categoriesNoMetaDescription: sCatMeta,
      },
    };
  }

  async overview() {
    const live = sql`status = 'published' AND deleted_at IS NULL`;

    const [counts] = await this.rows<Row>(sql`
      SELECT
        COUNT(*)::int AS published,
        COUNT(*) FILTER (WHERE COALESCE(TRIM(meta_title),'') = '')::int AS no_title,
        COUNT(*) FILTER (WHERE COALESCE(TRIM(meta_description),'') = '')::int AS no_desc,
        COUNT(*) FILTER (WHERE LENGTH(meta_title) > ${TITLE.max})::int AS title_long,
        COUNT(*) FILTER (WHERE LENGTH(TRIM(meta_title)) BETWEEN 1 AND ${TITLE.min - 1})::int AS title_short,
        COUNT(*) FILTER (WHERE LENGTH(meta_description) > ${DESC.max})::int AS desc_long,
        COUNT(*) FILTER (WHERE LENGTH(TRIM(meta_description)) BETWEEN 1 AND ${DESC.min - 1})::int AS desc_short,
        COUNT(*) FILTER (WHERE LENGTH(COALESCE(description,'')) < 120)::int AS thin,
        COUNT(*) FILTER (WHERE meta_title ILIKE 'Stub Meta Title%' OR meta_description ILIKE 'Stub meta description%')::int AS stub
      FROM products WHERE ${live}`);

    const [dupT] = await this.rows<Row>(sql`
      SELECT COUNT(*)::int AS n FROM (
        SELECT 1 FROM products WHERE ${live} AND COALESCE(TRIM(meta_title),'') <> ''
        GROUP BY LOWER(TRIM(meta_title)) HAVING COUNT(*) > 1) x`);
    const [dupD] = await this.rows<Row>(sql`
      SELECT COUNT(*)::int AS n FROM (
        SELECT 1 FROM products WHERE ${live} AND COALESCE(TRIM(meta_description),'') <> ''
        GROUP BY LOWER(TRIM(meta_description)) HAVING COUNT(*) > 1) x`);

    const sample = (where: ReturnType<typeof sql>) =>
      this.rows<Row>(sql`SELECT id, name, slug FROM products WHERE ${live} AND ${where} ORDER BY updated_at DESC LIMIT 5`);
    const [noTitle, noDescription, thin, stubText, titleLen, descLen] = await Promise.all([
      sample(sql`COALESCE(TRIM(meta_title),'') = ''`),
      sample(sql`COALESCE(TRIM(meta_description),'') = ''`),
      sample(sql`LENGTH(COALESCE(description,'')) < 120`),
      sample(sql`(meta_title ILIKE 'Stub Meta Title%' OR meta_description ILIKE 'Stub meta description%')`),
      sample(sql`(LENGTH(meta_title) > ${TITLE.max} OR LENGTH(TRIM(meta_title)) BETWEEN 1 AND ${TITLE.min - 1})`),
      sample(sql`(LENGTH(meta_description) > ${DESC.max} OR LENGTH(TRIM(meta_description)) BETWEEN 1 AND ${DESC.min - 1})`),
    ]);
    const dupTitleSamples = await this.rows<Row>(sql`
      SELECT MIN(name) AS name, MIN(slug) AS slug, COUNT(*)::int AS n, LEFT(MIN(meta_title), 80) AS value
      FROM products WHERE ${live} AND COALESCE(TRIM(meta_title),'') <> ''
      GROUP BY LOWER(TRIM(meta_title)) HAVING COUNT(*) > 1 ORDER BY n DESC LIMIT 5`);
    const dupDescSamples = await this.rows<Row>(sql`
      SELECT MIN(name) AS name, MIN(slug) AS slug, COUNT(*)::int AS n, LEFT(MIN(meta_description), 80) AS value
      FROM products WHERE ${live} AND COALESCE(TRIM(meta_description),'') <> ''
      GROUP BY LOWER(TRIM(meta_description)) HAVING COUNT(*) > 1 ORDER BY n DESC LIMIT 5`);

    const [img] = await this.rows<Row>(sql`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE COALESCE(TRIM(pi.alt),'') = '')::int AS empty_alt
      FROM product_images pi JOIN products p ON p.id = pi.product_id
      WHERE p.status = 'published' AND p.deleted_at IS NULL`);
    const emptyAlt = await this.rows<Row>(sql`
      SELECT p.id, p.name, p.slug FROM product_images pi JOIN products p ON p.id = pi.product_id
      WHERE p.status = 'published' AND p.deleted_at IS NULL AND COALESCE(TRIM(pi.alt),'') = '' LIMIT 5`);
    const dupAlt = await this.rows<Row>(sql`
      SELECT MIN(p.id::text) AS id, MIN(p.name) AS name, MIN(p.slug) AS slug
      FROM product_images pi JOIN products p ON p.id = pi.product_id
      WHERE p.status = 'published' AND p.deleted_at IS NULL AND COALESCE(TRIM(pi.alt),'') <> ''
      GROUP BY pi.product_id, LOWER(TRIM(pi.alt)) HAVING COUNT(*) > 1 LIMIT 50`);

    const aiRows = await this.rows<Row>(sql`
      SELECT status, COUNT(*)::int AS n, COALESCE(SUM(total_tokens),0)::bigint AS tokens,
             COALESCE(SUM(estimated_cost::numeric),0)::text AS cost
      FROM ai_request_logs WHERE created_at > NOW() - INTERVAL '30 days' GROUP BY status`);
    const byStatus = (st: string) => aiRows.find((r) => r.status === st);
    const topErrors = await this.rows<Row>(sql`
      SELECT LEFT(error, 140) AS error, COUNT(*)::int AS n FROM ai_request_logs
      WHERE status = 'error' AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY 1 ORDER BY n DESC LIMIT 5`);
    const [quota] = await this.rows<Row>(sql`
      SELECT COUNT(*)::int AS n,
             COUNT(*) FILTER (WHERE error ILIKE '%free_tier%' OR error ILIKE '%free tier%')::int AS free_tier,
             COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours')::int AS last24h,
             MAX(created_at)::text AS last_at
      FROM ai_request_logs
      WHERE status = 'error' AND created_at > NOW() - INTERVAL '30 days'
        AND (error ILIKE '%exceeded your current quota%' OR error ILIKE '%insufficient_quota%')`);
    const byModel = await this.rows<Row>(sql`
      SELECT provider, model, COUNT(*)::int AS n, COALESCE(SUM(total_tokens),0)::bigint AS tokens,
             COALESCE(SUM(estimated_cost::numeric),0)::text AS cost
      FROM ai_request_logs WHERE status = 'success' AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY 1,2 ORDER BY n DESC LIMIT 10`);
    const jobRows = await this.rows<Row>(sql`
      SELECT status, COUNT(*)::int AS n,
             COUNT(*) FILTER (WHERE status = 'pending' AND started_at IS NULL AND created_at < NOW() - INTERVAL '5 minutes')::int AS stuck
      FROM ai_jobs GROUP BY status`);

    const ai = this.config.ai;
    const liveProviders = [
      ai.openaiEnabled ? 'openai' : null,
      ai.geminiEnabled ? 'gemini' : null,
      ai.claudeEnabled ? 'claude' : null,
    ].filter(
      (p): p is string => Boolean(p),
    );
    const n = (v: unknown) => Number(v ?? 0);
    const { facts, factSamples } = await this.catalogueFacts();

    const inputs: SeoCheckInputs = {
      publishedProducts: n(counts?.published),
      noTitle: n(counts?.no_title),
      noDescription: n(counts?.no_desc),
      titleTooLong: n(counts?.title_long),
      titleTooShort: n(counts?.title_short),
      descTooLong: n(counts?.desc_long),
      descTooShort: n(counts?.desc_short),
      thinContent: n(counts?.thin),
      stubText: n(counts?.stub),
      duplicateTitleGroups: n(dupT?.n),
      duplicateDescriptionGroups: n(dupD?.n),
      imagesChecked: n(img?.total),
      imagesEmptyAlt: n(img?.empty_alt),
      duplicateAltGroups: dupAlt.length,
      samples: {
        noTitle: this.samples(noTitle),
        noDescription: this.samples(noDescription),
        thin: this.samples(thin),
        stubText: this.samples(stubText),
        titleLength: this.samples(titleLen),
        descLength: this.samples(descLen),
        duplicateTitles: this.samples(dupTitleSamples, (r) => `${r.n}× "${r.value}"`),
        duplicateDescriptions: this.samples(dupDescSamples, (r) => `${r.n}× "${r.value}"`),
        emptyAlt: this.samples(emptyAlt),
        dupAlt: this.samples(dupAlt.slice(0, 5)),
        ...factSamples,
      },
      facts,
      ai: {
        enabled: ai.enabled,
        liveProviders,
        success30d: n(byStatus('success')?.n),
        error30d: n(byStatus('error')?.n),
        quotaErrors30d: n(quota?.n),
        freeTierQuotaErrors30d: n(quota?.free_tier),
        quotaErrors24h: n(quota?.last24h),
        lastQuotaErrorAt: quota?.last_at ? String(quota.last_at) : null,
        tokens30d: aiRows.reduce((a, r) => a + n(r.tokens), 0),
        cost30d: aiRows.reduce((a, r) => a + Number(r.cost ?? 0), 0),
        topErrors: topErrors.map((r) => ({ error: String(r.error ?? ''), count: n(r.n) })),
      },
      jobs: {
        stuckPending: jobRows.reduce((a, r) => a + n(r.stuck), 0),
        failed: n(jobRows.find((r) => r.status === 'failed')?.n),
        pending: n(jobRows.find((r) => r.status === 'pending')?.n),
      },
    };

    return {
      generatedAt: new Date().toISOString(),
      scope: 'Stored catalogue data. Not a crawl and not evidence of indexing.',
      publishedProducts: inputs.publishedProducts,
      findings: buildSeoFindings(inputs),
      ai: {
        enabled: ai.enabled,
        providers: {
          openai: { configured: ai.openaiEnabled, model: ai.openaiModel, seoModel: ai.openaiTasks.tasks.seo.model, contentModel: ai.openaiTasks.tasks.content.model, budgetUsd: ai.openaiBudgetUsd },
          gemini: { configured: ai.geminiEnabled, fastModel: ai.geminiFastModel, smartModel: ai.geminiSmartModel },
          claude: { configured: ai.claudeEnabled, contentModel: ai.claudeContentModel, budgetUsd: ai.claudeBudgetUsd },
        },
        last30Days: {
          success: inputs.ai.success30d,
          errors: inputs.ai.error30d,
          totalTokens: inputs.ai.tokens30d,
          estimatedCostUsd: Number(inputs.ai.cost30d.toFixed(4)),
          byModel: byModel.map((r) => ({
            provider: String(r.provider), model: String(r.model ?? ''), requests: n(r.n),
            tokens: n(r.tokens), estimatedCostUsd: Number(Number(r.cost ?? 0).toFixed(4)),
          })),
          topErrors: inputs.ai.topErrors,
        },
      },
      jobs: inputs.jobs,
      catalogueFacts: facts,
      // Sources that are not connected are reported, never silently omitted or faked.
      sources: {
        searchConsole: { status: 'not_connected', note: 'No Search Console credentials configured; no query or click data is shown.' },
        crawl: { status: 'not_run_from_admin', note: 'Run `pnpm --filter web seo:validate:prod` for a rendered-HTML crawl.' },
      },
    };
  }
}
