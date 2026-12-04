/**
 * Pure rules for the daily SEO health snapshot: turning observations into
 * issues, a score, and a day-on-day comparison. No I/O here.
 *
 * The score is a quality-control indicator for staff. It says how many known
 * problems the site has today. It is not a Google score and predicts nothing
 * about rankings.
 */

export type HealthSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface HealthIssue {
  /** Stable id, so the same problem on two days is recognised as one. */
  id: string;
  severity: HealthSeverity;
  area: 'availability' | 'indexing' | 'metadata' | 'structured-data' | 'catalogue' | 'feed' | 'ai' | 'cache';
  title: string;
  /** How many pages/items are affected (1 for site-wide checks). */
  count: number;
  detail: string;
  fix: string;
  samples?: string[];
}

export interface PageObservation {
  url: string;
  kind: 'home' | 'product' | 'category' | 'static';
  status: number;
  ms: number;
  title: string | null;
  description: string | null;
  canonical: string | null;
  robots: string | null;
  h1Count: number;
  jsonLdBlocks: number;
  jsonLdInvalid: number;
  hasProductSchema: boolean;
  error?: string;
}

export interface HealthObservations {
  site: string;
  pages: PageObservation[];
  robots: { status: number; hash: string | null; disallowsAll: boolean; hasSitemap: boolean } | null;
  sitemap: { status: number; children: number; productUrls: number | null } | null;
  feed: { status: number; items: number | null } | null;
  /** Published products in the database; null when the query failed. */
  publishedProducts: number | null;
  /** Counts from the control center, keyed by finding id. */
  findings: Array<{ id: string; severity: string; title: string; count: number; action: string }>;
  ai: { stuckJobs: number; failedJobs: number; claudeSpendUsd: number | null; claudeBudgetUsd: number | null; openaiSpendUsd?: number | null; openaiBudgetUsd?: number | null };
}

const WEIGHT: Record<HealthSeverity, number> = { critical: 25, high: 8, medium: 3, low: 1 };

/** A page that should be indexable must say so; anything else is an issue. */
function pageIssues(p: PageObservation): HealthIssue[] {
  const out: HealthIssue[] = [];
  const where = p.url;
  const push = (id: string, severity: HealthSeverity, area: HealthIssue['area'], title: string, detail: string, fix: string) =>
    out.push({ id, severity, area, title, count: 1, detail, fix, samples: [where] });

  if (p.error || p.status === 0) {
    push('page-unreachable', p.kind === 'home' ? 'critical' : 'high', 'availability', 'Page could not be fetched', p.error ?? 'No response', 'Check the storefront Worker and the API health endpoint.');
    return out;
  }
  if (p.status >= 500) {
    push('page-5xx', p.kind === 'home' ? 'critical' : 'high', 'availability', 'Page returns a server error', `HTTP ${p.status}`, 'Check the storefront Worker logs for this URL.');
    return out;
  }
  if (p.status === 404) {
    push('page-404', 'high', 'indexing', 'A live catalogue URL returns 404', 'The URL came from the catalogue, so a 404 is usually a cached "not found" page.', 'Revalidate the page; check the API was reachable when it was rendered.');
    return out;
  }
  if (p.status !== 200) return out;

  if (/noindex/i.test(p.robots ?? '')) {
    push('page-noindex', 'critical', 'indexing', 'An indexable page is marked noindex', `robots: ${p.robots}`, 'Find what set noindex (thin-page gate, an API error at render time) and revalidate.');
  }
  if (!p.title?.trim()) push('page-title-missing', 'high', 'metadata', 'Page has no title', 'No <title> in the rendered HTML.', 'Check the metadata builder for this template.');
  if (!p.description?.trim()) push('page-description-missing', 'medium', 'metadata', 'Page has no meta description', 'No meta description in the rendered HTML.', 'Add a meta description for this page.');
  if (!p.canonical) {
    push('page-canonical-missing', 'high', 'indexing', 'Page has no canonical URL', 'No rel=canonical in the rendered HTML.', 'Check the metadata builder for this template.');
  } else if (stripTrailingSlash(p.canonical) !== stripTrailingSlash(p.url)) {
    push('page-canonical-mismatch', 'high', 'indexing', 'Canonical points somewhere else', `canonical: ${p.canonical}`, 'A clean catalogue URL should be its own canonical.');
  }
  if (p.h1Count !== 1) push('page-h1', 'low', 'metadata', p.h1Count === 0 ? 'Page has no H1' : 'Page has several H1s', `${p.h1Count} H1 elements`, 'Each page should have exactly one H1.');
  if (p.jsonLdInvalid > 0) push('page-jsonld-invalid', 'high', 'structured-data', 'Structured data does not parse', `${p.jsonLdInvalid} of ${p.jsonLdBlocks} JSON-LD blocks are invalid JSON.`, 'Fix the JSON-LD builder for this template.');
  if (p.kind === 'product' && !p.hasProductSchema) push('page-product-schema-missing', 'high', 'structured-data', 'Product page has no Product structured data', 'No Product or ProductGroup JSON-LD found.', 'Check productJsonLd on the product page.');
  if (p.ms > 8000) push('page-slow', 'medium', 'cache', 'Page took over 8 seconds', `${p.ms} ms`, 'Check the cache header for this URL; a cached page should answer in well under a second.');
  return out;
}

function stripTrailingSlash(u: string): string {
  return u.replace(/\/+$/, '');
}

/** Merges issues with the same id so 12 pages with one fault are one line. */
function merge(issues: HealthIssue[]): HealthIssue[] {
  const byId = new Map<string, HealthIssue>();
  for (const i of issues) {
    const prev = byId.get(i.id);
    if (!prev) {
      byId.set(i.id, { ...i, samples: [...(i.samples ?? [])] });
      continue;
    }
    prev.count += i.count;
    prev.samples = [...(prev.samples ?? []), ...(i.samples ?? [])].slice(0, 5);
    if (WEIGHT[i.severity] > WEIGHT[prev.severity]) prev.severity = i.severity;
  }
  return [...byId.values()];
}

const FINDING_SEVERITY: Record<string, HealthSeverity> = { critical: 'high', warning: 'medium', info: 'low' };

export function buildHealthIssues(o: HealthObservations): HealthIssue[] {
  const issues: HealthIssue[] = o.pages.flatMap(pageIssues);

  if (!o.robots || o.robots.status !== 200) {
    issues.push({ id: 'robots-unavailable', severity: 'critical', area: 'indexing', title: 'robots.txt is not available', count: 1, detail: `HTTP ${o.robots?.status ?? 'no response'}`, fix: 'Check app/robots.ts and the storefront Worker.' });
  } else {
    if (o.robots.disallowsAll) issues.push({ id: 'robots-blocks-all', severity: 'critical', area: 'indexing', title: 'robots.txt blocks the whole site', count: 1, detail: 'A "Disallow: /" rule applies to all crawlers.', fix: 'Remove the blanket Disallow at once.' });
    if (!o.robots.hasSitemap) issues.push({ id: 'robots-no-sitemap', severity: 'medium', area: 'indexing', title: 'robots.txt does not list the sitemap', count: 1, detail: 'No Sitemap: line.', fix: 'Add the sitemap index URL to robots.txt.' });
  }

  if (!o.sitemap || o.sitemap.status !== 200) {
    issues.push({ id: 'sitemap-unavailable', severity: 'critical', area: 'indexing', title: 'The sitemap index is not available', count: 1, detail: `HTTP ${o.sitemap?.status ?? 'no response'}`, fix: 'Check /sitemap.xml and the catalogue API.' });
  } else if (o.sitemap.productUrls != null && o.publishedProducts != null && o.publishedProducts > 0) {
    const diff = Math.abs(o.sitemap.productUrls - o.publishedProducts);
    if (diff / o.publishedProducts > 0.02 && diff >= 3) {
      issues.push({ id: 'sitemap-count-mismatch', severity: o.sitemap.productUrls === 0 ? 'critical' : 'high', area: 'indexing', title: 'Product sitemap does not match the catalogue', count: diff, detail: `${o.sitemap.productUrls} product URLs in the sitemap, ${o.publishedProducts} published products.`, fix: 'Check the product list API page size and the sitemap builder.' });
    }
  }

  if (o.feed) {
    if (o.feed.status !== 200) {
      issues.push({ id: 'feed-unavailable', severity: 'high', area: 'feed', title: 'The Merchant feed is not available', count: 1, detail: `HTTP ${o.feed.status}`, fix: 'Check /feed/google-merchant.xml.' });
    } else if (o.feed.items != null && o.publishedProducts != null && o.publishedProducts > 0) {
      const diff = Math.abs(o.feed.items - o.publishedProducts);
      if (diff / o.publishedProducts > 0.02 && diff >= 3) {
        issues.push({ id: 'feed-count-mismatch', severity: o.feed.items === 0 ? 'critical' : 'high', area: 'feed', title: 'Merchant feed does not match the catalogue', count: diff, detail: `${o.feed.items} feed items, ${o.publishedProducts} published products.`, fix: 'Check the feed route and the product list API.' });
      }
    }
  }

  for (const f of o.findings) {
    if (f.count <= 0) continue;
    issues.push({ id: `catalogue:${f.id}`, severity: FINDING_SEVERITY[f.severity] ?? 'low', area: 'catalogue', title: f.title, count: f.count, detail: `${f.count} affected, from stored catalogue data.`, fix: f.action });
  }

  if (o.ai.stuckJobs > 0) issues.push({ id: 'ai-jobs-stuck', severity: 'medium', area: 'ai', title: 'AI jobs are stuck', count: o.ai.stuckJobs, detail: `${o.ai.stuckJobs} job(s) pending for over an hour.`, fix: 'Check the worker service and the AI job list.' });
  if (o.ai.claudeSpendUsd != null && o.ai.claudeBudgetUsd != null && o.ai.claudeBudgetUsd > 0) {
    const ratio = o.ai.claudeSpendUsd / o.ai.claudeBudgetUsd;
    if (ratio >= 0.8) issues.push({ id: 'ai-budget-near-limit', severity: ratio >= 1 ? 'high' : 'medium', area: 'ai', title: 'Claude spend is near its ceiling', count: 1, detail: `$${o.ai.claudeSpendUsd.toFixed(2)} of $${o.ai.claudeBudgetUsd.toFixed(2)}.`, fix: 'Generation stops at the ceiling. Raise AI_CLAUDE_BUDGET_USD only as a deliberate decision.' });
  }

  const order: HealthSeverity[] = ['critical', 'high', 'medium', 'low'];
  return merge(issues).sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity) || b.count - a.count);
}

/**
 * 100 minus a fixed penalty per distinct issue, by severity. One issue counts
 * once however many pages it touches, so the number tracks how many kinds of
 * problem exist, and each point lost is traceable to a line in the list.
 */
export function healthScore(issues: HealthIssue[]): number {
  const penalty = issues.reduce((sum, i) => sum + WEIGHT[i.severity], 0);
  return Math.max(0, 100 - penalty);
}

export interface HealthDiff {
  newIssues: HealthIssue[];
  resolvedIds: string[];
  /** Issues whose affected count rose by more than 10% and by at least 5. */
  worsened: Array<{ id: string; title: string; from: number; to: number }>;
}

export function diffHealth(previous: HealthIssue[] | null, current: HealthIssue[]): HealthDiff {
  if (!previous) return { newIssues: [], resolvedIds: [], worsened: [] };
  const prev = new Map(previous.map((i) => [i.id, i]));
  const cur = new Map(current.map((i) => [i.id, i]));
  return {
    newIssues: current.filter((i) => !prev.has(i.id)),
    resolvedIds: previous.filter((i) => !cur.has(i.id)).map((i) => i.id),
    worsened: current
      .filter((i) => {
        const p = prev.get(i.id);
        return p && i.count - p.count >= 5 && i.count > p.count * 1.1;
      })
      .map((i) => ({ id: i.id, title: i.title, from: prev.get(i.id)!.count, to: i.count })),
  };
}

/**
 * What is worth interrupting someone for: a NEW critical or high issue.
 * Existing problems and catalogue gaps stay on the dashboard; repeating them
 * every morning would train people to ignore the alert.
 */
export function alertWorthy(diff: HealthDiff): HealthIssue[] {
  return diff.newIssues.filter((i) => (i.severity === 'critical' || i.severity === 'high') && i.area !== 'catalogue');
}

/** Extracts the SEO-relevant parts of a rendered page. Regex-level, by design: no DOM in the worker. */
export function observePage(url: string, kind: PageObservation['kind'], status: number, ms: number, html: string): PageObservation {
  const attr = (tag: string, name: string) => {
    const m = tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i'));
    return m ? decode(m[1] ?? '') : null;
  };
  const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
  const metaContent = (name: string) => {
    const tag = metas.find((t) => new RegExp(`name\\s*=\\s*"${name}"`, 'i').test(t));
    return tag ? attr(tag, 'content') : null;
  };
  const robotsTags = metas.filter((t) => /name\s*=\s*"robots"/i.test(t)).map((t) => attr(t, 'content') ?? '');
  const canonicalTag = (html.match(/<link\b[^>]*rel\s*=\s*"canonical"[^>]*>/i) ?? [])[0];
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) ?? [])[1];
  const blocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*"application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1] ?? '');
  let invalid = 0;
  let hasProduct = false;
  for (const b of blocks) {
    try {
      const data = JSON.parse(b);
      if (containsType(data, ['Product', 'ProductGroup'])) hasProduct = true;
    } catch {
      invalid += 1;
    }
  }
  return {
    url,
    kind,
    status,
    ms,
    title: title ? decode(title.trim()) : null,
    description: metaContent('description'),
    canonical: canonicalTag ? attr(canonicalTag, 'href') : null,
    robots: robotsTags.length ? robotsTags.join(' | ') : null,
    h1Count: (html.match(/<h1\b/gi) ?? []).length,
    jsonLdBlocks: blocks.length,
    jsonLdInvalid: invalid,
    hasProductSchema: hasProduct,
  };
}

function containsType(node: unknown, types: string[]): boolean {
  if (Array.isArray(node)) return node.some((n) => containsType(n, types));
  if (!node || typeof node !== 'object') return false;
  const rec = node as Record<string, unknown>;
  const t = rec['@type'];
  if (typeof t === 'string' && types.includes(t)) return true;
  if (Array.isArray(t) && t.some((x) => typeof x === 'string' && types.includes(x))) return true;
  return containsType(rec['@graph'], types);
}

function decode(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
