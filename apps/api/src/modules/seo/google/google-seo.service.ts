import { Inject, Injectable, Logger } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { createDatabase, dashboardSnapshots } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import {
  GOOGLE_SCOPES,
  buildJwtAssertion,
  findOpportunities,
  parseServiceAccount,
  reportWindows,
  toSearchRows,
  totals,
  type SearchOpportunity,
  type SearchRow,
} from './google-seo.rules';

export const GOOGLE_WEEKLY_METRIC_KEY = 'seo.google_weekly_clicks';
const TIMEOUT_MS = 30_000;
const WINDOW_DAYS = 28;

type SourceState = 'not_configured' | 'ok' | 'error';

export interface GoogleSeoSnapshot {
  date: string;
  generatedAt: string;
  windows: ReturnType<typeof reportWindows>;
  searchConsole:
    | { state: 'not_configured'; missing: string[] }
    | { state: 'error'; error: string }
    | {
        state: 'ok';
        site: string;
        current: ReturnType<typeof totals>;
        previous: ReturnType<typeof totals>;
        topPages: SearchRow[];
        topQueries: SearchRow[];
        pageOpportunities: SearchOpportunity[];
        queryOpportunities: SearchOpportunity[];
        byDevice: SearchRow[];
        sitemaps: Array<{ path: string; lastSubmitted?: string; isPending?: boolean; errors?: number; warnings?: number }>;
      };
  ga4:
    | { state: 'not_configured'; missing: string[] }
    | { state: 'error'; error: string }
    | {
        state: 'ok';
        propertyId: string;
        organic: Record<string, number>;
        landingPages: Array<{ page: string; sessions: number; engagedSessions: number; purchases: number; revenue: number }>;
      };
  pageSpeed:
    | { state: 'not_configured'; missing: string[] }
    | { state: 'error'; error: string }
    | { state: 'ok'; pages: Array<{ url: string; fieldData: Record<string, { p75: number; category: string }> | null; labPerformance: number | null }> };
}

/**
 * Read-only Google data for SEO decisions: Search Console, GA4 and PageSpeed.
 *
 * Each source is independent. One that is not configured says exactly which
 * setting is missing; one that fails says why. Nothing is ever estimated or
 * filled in when a source is unavailable.
 */
@Injectable()
export class GoogleSeoService {
  private readonly logger = new Logger(GoogleSeoService.name);
  private token: { value: string; expiresAt: number } | null = null;

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get settings() {
    return {
      account: parseServiceAccount(process.env.GOOGLE_SERVICE_ACCOUNT_JSON),
      accountProvided: Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()),
      site: process.env.GSC_SITE_URL?.trim() || null,
      propertyId: process.env.GA4_PROPERTY_ID?.trim() || null,
      pageSpeedKey: process.env.PAGESPEED_API_KEY?.trim() || null,
      web: (process.env.WEB_URL ?? process.env.STOREFRONT_URL ?? process.env.WEB_APP_URL ?? '').replace(/\/+$/, ''),
    };
  }

  /** Which sources are set up. Never returns a credential. */
  status() {
    const s = this.settings;
    const accountIssue = !s.accountProvided ? ['GOOGLE_SERVICE_ACCOUNT_JSON'] : s.account ? [] : ['GOOGLE_SERVICE_ACCOUNT_JSON (set, but not a readable service-account key)'];
    return {
      serviceAccountEmail: s.account?.client_email ?? null,
      searchConsole: { configured: Boolean(s.account && s.site), missing: [...accountIssue, ...(s.site ? [] : ['GSC_SITE_URL'])] },
      ga4: { configured: Boolean(s.account && s.propertyId), missing: [...accountIssue, ...(s.propertyId ? [] : ['GA4_PROPERTY_ID'])] },
      pageSpeed: { configured: Boolean(s.pageSpeedKey), missing: s.pageSpeedKey ? [] : ['PAGESPEED_API_KEY'] },
      merchantCenter: { configured: false, missing: ['Not built: needs a Merchant Center account id and Content API access for the same service account'] },
    };
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value;
    const account = this.settings.account;
    if (!account) throw new Error('No service account configured');
    const res = await fetch(account.token_uri ?? 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: buildJwtAssertion(account, GOOGLE_SCOPES) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
    if (!res.ok || !json.access_token) throw new Error(`Google sign-in failed: ${json.error_description ?? json.error ?? res.status}`);
    this.token = { value: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000 };
    return this.token.value;
  }

  private async google<T>(url: string, body?: unknown): Promise<T> {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${await this.accessToken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (!res.ok) throw new Error(`${res.status}: ${json.error?.message ?? 'request failed'}`.slice(0, 300));
    return json;
  }

  private async searchAnalytics(site: string, range: [string, string], dimension: 'page' | 'query' | 'device', rowLimit: number): Promise<SearchRow[]> {
    const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
    const data = await this.google<{ rows?: unknown[] }>(url, { startDate: range[0], endDate: range[1], dimensions: [dimension], rowLimit, type: 'web' });
    return toSearchRows(data.rows);
  }

  private async searchConsole(windows: ReturnType<typeof reportWindows>): Promise<GoogleSeoSnapshot['searchConsole']> {
    const status = this.status().searchConsole;
    const site = this.settings.site;
    if (!status.configured || !site) return { state: 'not_configured', missing: status.missing };
    try {
      const [pages, prevPages, queries, prevQueries, byDevice, sitemaps] = await Promise.all([
        this.searchAnalytics(site, windows.current, 'page', 1000),
        this.searchAnalytics(site, windows.previous, 'page', 1000),
        this.searchAnalytics(site, windows.current, 'query', 1000),
        this.searchAnalytics(site, windows.previous, 'query', 1000),
        this.searchAnalytics(site, windows.current, 'device', 10),
        this.google<{ sitemap?: Array<{ path: string; lastSubmitted?: string; isPending?: boolean; errors?: string; warnings?: string }> }>(
          `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps`,
        ),
      ]);
      const byClicks = (rows: SearchRow[]) => [...rows].sort((a, b) => b.clicks - a.clicks).slice(0, 25);
      return {
        state: 'ok',
        site,
        current: totals(pages),
        previous: totals(prevPages),
        topPages: byClicks(pages),
        topQueries: byClicks(queries),
        pageOpportunities: findOpportunities(pages, prevPages),
        queryOpportunities: findOpportunities(queries, prevQueries),
        byDevice,
        sitemaps: (sitemaps.sitemap ?? []).map((s) => ({ path: s.path, lastSubmitted: s.lastSubmitted, isPending: s.isPending, errors: Number(s.errors ?? 0), warnings: Number(s.warnings ?? 0) })),
      };
    } catch (err) {
      return { state: 'error', error: err instanceof Error ? err.message : String(err) };
    }
  }

  private async ga4(windows: ReturnType<typeof reportWindows>): Promise<GoogleSeoSnapshot['ga4']> {
    const status = this.status().ga4;
    const propertyId = this.settings.propertyId;
    if (!status.configured || !propertyId) return { state: 'not_configured', missing: status.missing };
    const organicOnly = { filter: { fieldName: 'sessionDefaultChannelGroup', stringFilter: { matchType: 'EXACT', value: 'Organic Search' } } };
    const dateRanges = [{ startDate: windows.current[0], endDate: windows.current[1] }];
    const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`;
    type Report = { metricHeaders?: Array<{ name: string }>; rows?: Array<{ dimensionValues?: Array<{ value: string }>; metricValues?: Array<{ value: string }> }> };
    try {
      const metricNames = ['sessions', 'engagedSessions', 'itemsViewed', 'addToCarts', 'checkouts', 'ecommercePurchases', 'purchaseRevenue'];
      const [summary, landing] = await Promise.all([
        this.google<Report>(url, { dateRanges, metrics: metricNames.map((name) => ({ name })), dimensionFilter: organicOnly }),
        this.google<Report>(url, {
          dateRanges,
          dimensions: [{ name: 'landingPagePlusQueryString' }],
          metrics: ['sessions', 'engagedSessions', 'ecommercePurchases', 'purchaseRevenue'].map((name) => ({ name })),
          dimensionFilter: organicOnly,
          orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
          limit: 25,
        }),
      ]);
      const organic: Record<string, number> = {};
      (summary.metricHeaders ?? []).forEach((h, i) => {
        organic[h.name] = Number(summary.rows?.[0]?.metricValues?.[i]?.value ?? 0);
      });
      organic.conversionRate = organic.sessions ? (organic.ecommercePurchases ?? 0) / organic.sessions : 0;
      return {
        state: 'ok',
        propertyId,
        organic,
        landingPages: (landing.rows ?? []).map((r) => ({
          page: r.dimensionValues?.[0]?.value ?? '',
          sessions: Number(r.metricValues?.[0]?.value ?? 0),
          engagedSessions: Number(r.metricValues?.[1]?.value ?? 0),
          purchases: Number(r.metricValues?.[2]?.value ?? 0),
          revenue: Number(r.metricValues?.[3]?.value ?? 0),
        })),
      };
    } catch (err) {
      return { state: 'error', error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Field data (real Chrome users, 28 days) is reported apart from the one-off lab score. */
  private async pageSpeed(): Promise<GoogleSeoSnapshot['pageSpeed']> {
    const { pageSpeedKey, web } = this.settings;
    if (!pageSpeedKey) return { state: 'not_configured', missing: ['PAGESPEED_API_KEY'] };
    if (!/^https:\/\//.test(web)) return { state: 'error', error: 'No public storefront URL configured (WEB_APP_URL)' };
    try {
      const pages = [];
      for (const path of ['/', '/products']) {
        const url = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(web + path)}&strategy=mobile&category=performance&key=${encodeURIComponent(pageSpeedKey)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
          loadingExperience?: { metrics?: Record<string, { percentile: number; category: string }> };
          lighthouseResult?: { categories?: { performance?: { score?: number } } };
        };
        if (!res.ok) throw new Error(`${res.status}: ${json.error?.message ?? 'request failed'}`.slice(0, 200));
        const metrics = json.loadingExperience?.metrics;
        pages.push({
          url: web + path,
          fieldData: metrics ? Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, { p75: v.percentile, category: v.category }])) : null,
          labPerformance: json.lighthouseResult?.categories?.performance?.score != null ? Math.round(json.lighthouseResult.categories.performance.score * 100) : null,
        });
      }
      return { state: 'ok', pages };
    } catch (err) {
      return { state: 'error', error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Pulls every configured source and stores one snapshot for the day. */
  async sync(): Promise<GoogleSeoSnapshot> {
    const windows = reportWindows(WINDOW_DAYS);
    const [searchConsole, ga4, pageSpeed] = await Promise.all([this.searchConsole(windows), this.ga4(windows), this.pageSpeed()]);
    const snapshot: GoogleSeoSnapshot = { date: new Date().toISOString().slice(0, 10), generatedAt: new Date().toISOString(), windows, searchConsole, ga4, pageSpeed };

    const states: SourceState[] = [searchConsole.state, ga4.state, pageSpeed.state];
    if (states.every((s) => s === 'not_configured')) return snapshot; // nothing to store

    const clicks = searchConsole.state === 'ok' ? searchConsole.current.clicks : 0;
    await this.drizzle.db
      .insert(dashboardSnapshots)
      .values({ snapshotDate: snapshot.date, metricKey: GOOGLE_WEEKLY_METRIC_KEY, metricValue: String(clicks), metadata: { snapshot } })
      .onConflictDoUpdate({
        target: [dashboardSnapshots.snapshotDate, dashboardSnapshots.metricKey],
        set: { metricValue: String(clicks), metadata: { snapshot }, updatedAt: new Date() },
      });
    this.logger.log(`Google SEO sync: search console ${searchConsole.state}, GA4 ${ga4.state}, PageSpeed ${pageSpeed.state}`);
    return snapshot;
  }

  async latest(): Promise<GoogleSeoSnapshot | null> {
    const rows = await this.drizzle.db
      .select({ metadata: dashboardSnapshots.metadata })
      .from(dashboardSnapshots)
      .where(eq(dashboardSnapshots.metricKey, GOOGLE_WEEKLY_METRIC_KEY))
      .orderBy(desc(dashboardSnapshots.snapshotDate))
      .limit(1);
    return (rows[0]?.metadata as { snapshot?: GoogleSeoSnapshot } | undefined)?.snapshot ?? null;
  }

  /** True when at least one source has credentials, so the weekly job is worth scheduling. */
  get anyConfigured(): boolean {
    const s = this.status();
    return s.searchConsole.configured || s.ga4.configured || s.pageSpeed.configured;
  }
}
