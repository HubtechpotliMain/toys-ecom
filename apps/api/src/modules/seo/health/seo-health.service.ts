import { createHash } from 'crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { createDatabase, dashboardSnapshots } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';
import { resolveStorefrontUrl } from '../../../common/storefront-url';
import { AlertNotifyService } from '../../analytics/engines/alert-notify.service';
import { SeoControlCenterService } from '../engines/seo-control-center.service';
import {
  alertWorthy,
  buildHealthIssues,
  diffHealth,
  healthScore,
  observePage,
  type HealthIssue,
  type HealthObservations,
  type PageObservation,
} from './seo-health.rules';

/** One row per day in `dashboard_snapshots`; the snapshot itself is in `metadata`. */
export const SEO_HEALTH_METRIC_KEY = 'seo.health_score';

const USER_AGENT = 'KhilonaJunction-SEO-Health/1.0 (+internal daily check)';
/** One request at a time with a pause: a burst has cached "not found" pages before. */
const REQUEST_GAP_MS = 2000;
const FETCH_TIMEOUT_MS = 25_000;
const PRODUCT_SAMPLE = 8;
const CATEGORY_SAMPLE = 4;

export interface SeoHealthSnapshot {
  date: string;
  generatedAt: string;
  site: string;
  score: number;
  counts: Record<'critical' | 'high' | 'medium' | 'low', number>;
  issues: HealthIssue[];
  newIssueIds: string[];
  resolvedIds: string[];
  worsened: Array<{ id: string; title: string; from: number; to: number }>;
  checked: { pages: number; robots: boolean; sitemap: boolean; feed: boolean; catalogue: boolean };
  pages: Array<Pick<PageObservation, 'url' | 'kind' | 'status' | 'ms'>>;
  robotsHash: string | null;
  robotsChanged: boolean;
  alerted: number;
}

type Row = Record<string, unknown>;

@Injectable()
export class SeoHealthService {
  private readonly logger = new Logger(SeoHealthService.name);
  private running: Promise<SeoHealthSnapshot> | null = null;

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
    private readonly controlCenter: SeoControlCenterService,
    private readonly alerts: AlertNotifyService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  /** The public storefront origin, or null when it is not configured for this environment. */
  private siteUrl(): string | null {
    return resolveStorefrontUrl();
  }

  /** Runs once even if the schedule and an admin click overlap. */
  run(opts: { alert?: boolean } = {}): Promise<SeoHealthSnapshot> {
    if (!this.running) {
      this.running = this.runOnce(opts).finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  private async runOnce(opts: { alert?: boolean }): Promise<SeoHealthSnapshot> {
    const site = this.siteUrl();
    const today = new Date().toISOString().slice(0, 10);
    const previous = await this.latest(today);

    const overview = await this.controlCenter.overview().catch((err) => {
      this.logger.warn(`Control center unavailable for the health run: ${String(err)}`);
      return null;
    });

    const obs: HealthObservations = {
      site: site ?? '',
      pages: [],
      robots: null,
      sitemap: null,
      feed: null,
      publishedProducts: overview?.publishedProducts ?? null,
      findings: (overview?.findings ?? []).map((f) => ({ id: f.id, severity: f.severity, title: f.title, count: f.count, action: f.action })),
      ai: {
        stuckJobs: overview?.jobs?.stuckPending ?? 0,
        failedJobs: overview?.jobs?.failed ?? 0,
        claudeSpendUsd: await this.claudeSpend(),
        claudeBudgetUsd: this.config.ai.claudeEnabled ? Number(this.config.ai.claudeBudgetUsd) : null,
        openaiSpendUsd: await this.claudeSpend('openai'),
        openaiBudgetUsd: this.config.ai.openaiBudgetUsd,
      },
    };

    let robotsHash: string | null = null;
    if (site) {
      obs.robots = await this.probeRobots(site);
      robotsHash = obs.robots?.hash ?? null;
      obs.sitemap = await this.probeSitemap(site);
      obs.feed = await this.probeFeed(site);
      for (const target of await this.sampleTargets(site)) {
        obs.pages.push(await this.probePage(target.url, target.kind));
        await sleep(REQUEST_GAP_MS);
      }
    } else {
      this.logger.warn('No storefront URL configured (WEB_APP_URL); the health run checks stored data only.');
    }

    let issues = buildHealthIssues(obs);
    if (!site) {
      // Not checked is not the same as broken: drop the availability findings
      // that only exist because nothing was fetched.
      issues = issues.filter((i) => !['robots-unavailable', 'sitemap-unavailable'].includes(i.id));
    }

    const robotsChanged = Boolean(previous?.robotsHash && robotsHash && previous.robotsHash !== robotsHash);
    if (robotsChanged) {
      issues.unshift({
        id: `robots-changed:${today}`,
        severity: 'high',
        area: 'indexing',
        title: 'robots.txt changed since the last run',
        count: 1,
        detail: 'The file differs from the previous snapshot. A change here can block or unblock the whole site.',
        fix: 'Read /robots.txt and confirm the change was intended.',
      });
    }

    const diff = diffHealth(previous?.issues ?? null, issues);
    const toAlert = opts.alert === false ? [] : alertWorthy(diff);

    const snapshot: SeoHealthSnapshot = {
      date: today,
      generatedAt: new Date().toISOString(),
      site: site ?? 'not configured',
      score: healthScore(issues),
      counts: {
        critical: issues.filter((i) => i.severity === 'critical').length,
        high: issues.filter((i) => i.severity === 'high').length,
        medium: issues.filter((i) => i.severity === 'medium').length,
        low: issues.filter((i) => i.severity === 'low').length,
      },
      issues,
      newIssueIds: diff.newIssues.map((i) => i.id),
      resolvedIds: diff.resolvedIds,
      worsened: diff.worsened,
      checked: {
        pages: obs.pages.length,
        robots: Boolean(obs.robots),
        sitemap: Boolean(obs.sitemap),
        feed: Boolean(obs.feed),
        catalogue: Boolean(overview),
      },
      pages: obs.pages.map((p) => ({ url: p.url, kind: p.kind, status: p.status, ms: p.ms })),
      robotsHash,
      robotsChanged,
      alerted: toAlert.length,
    };

    await this.save(snapshot);

    if (toAlert.length) {
      // One grouped message, never one per issue.
      const worst = toAlert.some((i) => i.severity === 'critical') ? 'critical' : 'warning';
      await this.alerts
        .notifyAlert({
          title: `SEO health: ${toAlert.length} new issue${toAlert.length === 1 ? '' : 's'} (score ${snapshot.score})`,
          message: toAlert.map((i) => `${i.severity.toUpperCase()}: ${i.title} (${i.detail})`).join(' | ').slice(0, 1500),
          severity: worst,
          alertType: 'seo_health',
          eventId: `seo-health-${today}`,
        })
        .catch((err) => this.logger.warn(`SEO health alert not sent: ${String(err)}`));
    }

    this.logger.log(`SEO health ${today}: score ${snapshot.score}, ${issues.length} issues, ${toAlert.length} alerted`);
    return snapshot;
  }

  /** Latest snapshot, optionally the latest strictly before a date. */
  async latest(before?: string): Promise<SeoHealthSnapshot | null> {
    const rows = await this.db
      .select({ metadata: dashboardSnapshots.metadata })
      .from(dashboardSnapshots)
      .where(
        before
          ? and(eq(dashboardSnapshots.metricKey, SEO_HEALTH_METRIC_KEY), sql`${dashboardSnapshots.snapshotDate} < ${before}`)
          : eq(dashboardSnapshots.metricKey, SEO_HEALTH_METRIC_KEY),
      )
      .orderBy(desc(dashboardSnapshots.snapshotDate))
      .limit(1);
    const meta = rows[0]?.metadata as { snapshot?: SeoHealthSnapshot } | undefined;
    return meta?.snapshot ?? null;
  }

  /** Score and issue counts per day, newest last, for the trend chart. */
  async history(days = 30): Promise<Array<{ date: string; score: number; counts: SeoHealthSnapshot['counts'] | null }>> {
    const rows = await this.db
      .select({ date: dashboardSnapshots.snapshotDate, value: dashboardSnapshots.metricValue, metadata: dashboardSnapshots.metadata })
      .from(dashboardSnapshots)
      .where(eq(dashboardSnapshots.metricKey, SEO_HEALTH_METRIC_KEY))
      .orderBy(desc(dashboardSnapshots.snapshotDate))
      .limit(Math.min(Math.max(days, 1), 180));
    return rows
      .map((r) => ({
        date: String(r.date),
        score: Number(r.value),
        counts: (r.metadata as { snapshot?: SeoHealthSnapshot } | null)?.snapshot?.counts ?? null,
      }))
      .reverse();
  }

  private async save(snapshot: SeoHealthSnapshot): Promise<void> {
    await this.db
      .insert(dashboardSnapshots)
      .values({ snapshotDate: snapshot.date, metricKey: SEO_HEALTH_METRIC_KEY, metricValue: String(snapshot.score), metadata: { snapshot } })
      .onConflictDoUpdate({
        target: [dashboardSnapshots.snapshotDate, dashboardSnapshots.metricKey],
        set: { metricValue: String(snapshot.score), metadata: { snapshot }, updatedAt: new Date() },
      });
  }

  /** Recorded spend for one AI provider (Claude by default). */
  private async claudeSpend(provider: 'claude' | 'openai' = 'claude'): Promise<number | null> {
    try {
      const res = (await this.db.execute(
        sql`SELECT COALESCE(SUM(estimated_cost), 0)::float AS spent FROM ai_request_logs WHERE provider = ${provider}`,
      )) as unknown as Row[];
      return Number(res?.[0]?.spent ?? 0);
    } catch {
      return null;
    }
  }

  /** Home, the product index, and a daily-rotating slice of products and categories. */
  private async sampleTargets(site: string): Promise<Array<{ url: string; kind: PageObservation['kind'] }>> {
    const targets: Array<{ url: string; kind: PageObservation['kind'] }> = [
      { url: `${site}/`, kind: 'home' },
      { url: `${site}/products`, kind: 'static' },
    ];
    const day = Math.floor(Date.now() / 86_400_000);
    try {
      const [{ n = 0 } = {}] = (await this.db.execute(
        sql`SELECT COUNT(*)::int AS n FROM products WHERE status = 'published' AND deleted_at IS NULL`,
      )) as unknown as Array<{ n?: number }>;
      const total = Number(n) || 0;
      if (total > 0) {
        const offset = (day * PRODUCT_SAMPLE) % total;
        const products = (await this.db.execute(sql`
          SELECT slug FROM products
          WHERE status = 'published' AND deleted_at IS NULL
          ORDER BY slug OFFSET ${offset} LIMIT ${PRODUCT_SAMPLE}
        `)) as unknown as Row[];
        for (const p of products) if (p.slug) targets.push({ url: `${site}/products/${String(p.slug)}`, kind: 'product' });
      }
      const categories = (await this.db.execute(sql`
        SELECT c.slug FROM categories c
        WHERE c.is_active = true AND c.deleted_at IS NULL
          AND EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id AND p.status = 'published' AND p.deleted_at IS NULL)
        ORDER BY c.slug
      `)) as unknown as Row[];
      if (categories.length) {
        for (let i = 0; i < Math.min(CATEGORY_SAMPLE, categories.length); i++) {
          const c = categories[(day * CATEGORY_SAMPLE + i) % categories.length];
          if (c?.slug) targets.push({ url: `${site}/categories/${String(c.slug).toLowerCase()}`, kind: 'category' });
        }
      }
    } catch (err) {
      this.logger.warn(`Could not pick sample pages: ${String(err)}`);
    }
    return targets;
  }

  private async fetchText(url: string): Promise<{ status: number; body: string; ms: number; error?: string }> {
    const started = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xml;q=0.9,*/*;q=0.8' },
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const body = await res.text();
      return { status: res.status, body, ms: Date.now() - started };
    } catch (err) {
      return { status: 0, body: '', ms: Date.now() - started, error: String(err).slice(0, 200) };
    }
  }

  private async probePage(url: string, kind: PageObservation['kind']): Promise<PageObservation> {
    const res = await this.fetchText(url);
    const page = observePage(url, kind, res.status, res.ms, res.body);
    return res.error ? { ...page, error: res.error } : page;
  }

  private async probeRobots(site: string): Promise<HealthObservations['robots']> {
    const res = await this.fetchText(`${site}/robots.txt`);
    if (res.status !== 200) return { status: res.status, hash: null, disallowsAll: false, hasSitemap: false };
    return {
      status: 200,
      hash: createHash('sha256').update(res.body).digest('hex').slice(0, 16),
      disallowsAll: robotsBlocksEverything(res.body),
      hasSitemap: /^sitemap:\s*\S+/im.test(res.body),
    };
  }

  private async probeSitemap(site: string): Promise<HealthObservations['sitemap']> {
    const index = await this.fetchText(`${site}/sitemap.xml`);
    if (index.status !== 200) return { status: index.status, children: 0, productUrls: null };
    const children = [...index.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? '');
    let productUrls: number | null = null;
    for (const child of children.filter((c) => /\/products-\d+\.xml/.test(c))) {
      await sleep(REQUEST_GAP_MS);
      const res = await this.fetchText(child);
      if (res.status !== 200) continue;
      productUrls = (productUrls ?? 0) + (res.body.match(/<url>/g) ?? []).length;
    }
    return { status: 200, children: children.length, productUrls };
  }

  private async probeFeed(site: string): Promise<HealthObservations['feed']> {
    await sleep(REQUEST_GAP_MS);
    const res = await this.fetchText(`${site}/feed/google-merchant.xml`);
    if (res.status !== 200) return { status: res.status, items: null };
    return { status: 200, items: (res.body.match(/<item>/g) ?? []).length };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** True when the `User-agent: *` group has a bare `Disallow: /`. */
export function robotsBlocksEverything(robots: string): boolean {
  let inStar = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const [key, ...rest] = line.split(':');
    const value = rest.join(':').trim();
    if (/^user-agent$/i.test(key ?? '')) inStar = value === '*';
    else if (inStar && /^disallow$/i.test(key ?? '') && value === '/') return true;
  }
  return false;
}
