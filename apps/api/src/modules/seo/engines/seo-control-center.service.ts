import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';

export type FindingSeverity = 'critical' | 'warning' | 'info';
export type FindingCategory = 'metadata' | 'content' | 'images' | 'ai' | 'jobs';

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
}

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
    const liveProviders = [ai.openaiEnabled ? 'openai' : null, ai.geminiEnabled ? 'gemini' : null].filter(
      (p): p is string => Boolean(p),
    );
    const n = (v: unknown) => Number(v ?? 0);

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
      },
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
          openai: { configured: ai.openaiEnabled, model: ai.openaiModel },
          gemini: { configured: ai.geminiEnabled, fastModel: ai.geminiFastModel, smartModel: ai.geminiSmartModel },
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
      // Sources that are not connected are reported, never silently omitted or faked.
      sources: {
        searchConsole: { status: 'not_connected', note: 'No Search Console credentials configured; no query or click data is shown.' },
        crawl: { status: 'not_run_from_admin', note: 'Run `pnpm --filter web seo:validate:prod` for a rendered-HTML crawl.' },
      },
    };
  }
}
