#!/usr/bin/env node
/**
 * SEO validation crawler.
 *
 *   node scripts/seo-validate.mjs [--base https://www.khilonajunction.com] [--max 150]
 *                                 [--urls a,b,c] [--json out.json] [--strict]
 *
 * Discovers URLs from the sitemap index (or takes --urls), fetches each page
 * with a Googlebot user agent and reports, per page and in aggregate:
 *   status code, redirect chain, canonical (missing / mismatch / redirecting),
 *   robots directive, title (missing / too long / too short / duplicate),
 *   description (missing / too long / duplicate), H1 (missing / multiple),
 *   JSON-LD (present, parses, expected @type per URL pattern), images
 *   without alt, internal link count, and sitemap URLs that are noindex or
 *   do not return 200.
 *
 * Exit code is non-zero under --strict when any ERROR-level finding exists,
 * so it can gate CI. Runs on Node 22 with no dependencies.
 */
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);

const BASE = (opt('base', process.env.SEO_VALIDATE_BASE ?? 'http://localhost:3000')).replace(/\/$/, '');
const MAX = Number(opt('max', 150));
const STRICT = flag('strict');
const JSON_OUT = opt('json', null);
const UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html) khilona-seo-validate';

const TITLE_MAX = 65;
const TITLE_MIN = 20;
const DESC_MAX = 165;
const DESC_MIN = 50;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

function attr(tag, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[2] ?? m[3] ?? m[4] ?? '') : null;
}

function metaContent(html, matcher) {
  const tags = html.match(/<meta\s[^>]*>/gi) ?? [];
  for (const t of tags) {
    const name = (attr(t, 'name') ?? attr(t, 'property') ?? '').toLowerCase();
    if (name === matcher) return decode(attr(t, 'content') ?? '');
  }
  return null;
}

function linkRel(html, rel) {
  const tags = html.match(/<link\s[^>]*>/gi) ?? [];
  for (const t of tags) {
    if ((attr(t, 'rel') ?? '').toLowerCase() === rel) return attr(t, 'href');
  }
  return null;
}

function expectedTypes(pathname) {
  if (/^\/products\/[^/]+$/.test(pathname)) return ['Product', 'BreadcrumbList'];
  if (/^\/categories\/[^/]+(\/[^/]+)?$/.test(pathname)) return ['CollectionPage', 'BreadcrumbList'];
  if (/^\/brands\/[^/]+$/.test(pathname)) return ['CollectionPage', 'BreadcrumbList'];
  if (/^\/collections\/[^/]+$/.test(pathname)) return ['CollectionPage', 'BreadcrumbList'];
  if (/^\/explore\/[^/]+\/[^/]+$/.test(pathname)) return ['CollectionPage', 'BreadcrumbList'];
  if (/^\/blog\/[^/]+$/.test(pathname)) return ['BlogPosting', 'BreadcrumbList'];
  if (pathname === '/') return ['OnlineStore', 'WebSite'];
  return [];
}

function collectTypes(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.forEach((n) => collectTypes(n, out));
  if (node['@type']) (Array.isArray(node['@type']) ? node['@type'] : [node['@type']]).forEach((t) => out.add(t));
  if (node['@graph']) collectTypes(node['@graph'], out);
  for (const k of ['mainEntity', 'itemListElement', 'about', 'offers']) if (node[k]) collectTypes(node[k], out);
}

async function fetchFollow(url) {
  const chain = [];
  let current = url;
  for (let hop = 0; hop < 6; hop += 1) {
    const res = await fetch(current, { redirect: 'manual', headers: { 'user-agent': UA, accept: 'text/html,application/xml' } });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      chain.push({ url: current, status: res.status });
      current = new URL(loc, current).toString();
      continue;
    }
    const body = res.status === 204 ? '' : await res.text();
    return { finalUrl: current, status: res.status, chain, body, headers: res.headers };
  }
  return { finalUrl: current, status: 0, chain, body: '', headers: new Headers() };
}

// ─── Discovery ────────────────────────────────────────────────────────────────

async function discoverFromSitemap() {
  const out = [];
  const index = await fetchFollow(`${BASE}/sitemap.xml`);
  if (index.status !== 200) return { urls: out, error: `sitemap.xml returned ${index.status}` };
  const children = [...index.body.matchAll(/<sitemap>[\s\S]*?<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1]));
  const sources = children.length ? children : [`${BASE}/sitemap.xml`];
  for (const src of sources) {
    const res = await fetchFollow(src.replace(/^https?:\/\/[^/]+/, BASE));
    if (res.status !== 200) {
      out.push({ url: src, sitemapError: `child sitemap ${res.status}` });
      continue;
    }
    const before = out.length;
    for (const m of res.body.matchAll(/<url>[\s\S]*?<loc>([^<]+)<\/loc>/g)) out.push({ url: decode(m[1]), fromSitemap: src });
    // An empty child is still valid XML, so nothing else notices it: the
    // product sitemap served 0 URLs in production for weeks this way.
    if (out.length === before) out.push({ url: src, sitemapError: 'child sitemap lists 0 URLs' });
  }
  return { urls: out };
}

/** The Merchant feed is valid RSS even with no products, so count the items. */
async function auditMerchantFeed() {
  const url = `${BASE}/feed/google-merchant.xml`;
  const res = await fetchFollow(url);
  const items = res.status === 200 ? (res.body.match(/<item>/g) ?? []).length : 0;
  const findings = [];
  if (res.status !== 200) findings.push({ level: 'ERROR', code: 'merchant-feed', detail: `status ${res.status}` });
  else if (items === 0) findings.push({ level: 'ERROR', code: 'merchant-feed', detail: 'feed lists 0 items' });
  else findings.push({ level: 'INFO', code: 'merchant-feed-items', detail: String(items) });
  return { url, status: res.status, findings };
}

function sample(urls, max) {
  // Keep coverage across page types rather than the first N products.
  const buckets = new Map();
  for (const u of urls) {
    const key = new URL(u.url).pathname.split('/')[1] || 'root';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(u);
  }
  const out = [];
  let round = 0;
  while (out.length < max) {
    let added = false;
    for (const list of buckets.values()) {
      if (list[round]) {
        out.push(list[round]);
        added = true;
        if (out.length >= max) break;
      }
    }
    if (!added) break;
    round += 1;
  }
  return out;
}

// ─── Page audit ───────────────────────────────────────────────────────────────

async function auditPage(entry) {
  const target = entry.url.replace(/^https?:\/\/[^/]+/, BASE);
  const findings = [];
  const add = (level, code, detail) => findings.push({ level, code, detail });
  const res = await fetchFollow(target);
  const pathname = new URL(target).pathname;

  if (entry.fromSitemap && res.chain.length) add('ERROR', 'sitemap-url-redirects', `${res.chain.map((c) => c.status).join('→')} → ${res.finalUrl}`);
  if (res.chain.length > 1) add('WARN', 'redirect-chain', res.chain.map((c) => `${c.status} ${c.url}`).join(' → '));
  if (res.status !== 200) {
    add(entry.fromSitemap ? 'ERROR' : 'WARN', 'status', String(res.status));
    return { url: entry.url, status: res.status, findings };
  }

  const html = res.body;
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) ?? [])[1] ?? '');
  const description = metaContent(html, 'description');
  const robots = metaContent(html, 'robots') ?? '';
  const canonical = linkRel(html, 'canonical');
  const ogImage = metaContent(html, 'og:image');
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')));
  const imgs = html.match(/<img\s[^>]*>/gi) ?? [];
  const noAlt = imgs.filter((t) => attr(t, 'alt') === null).length;
  const emptyAlt = imgs.filter((t) => attr(t, 'alt') === '').length;
  const links = (html.match(/<a\s[^>]*href=["']\/[^"']*["']/gi) ?? []).length;
  const noindex = /noindex/i.test(robots);

  if (!title) add('ERROR', 'title-missing');
  else if (title.length > TITLE_MAX) add('WARN', 'title-long', `${title.length} chars: ${title}`);
  else if (title.length < TITLE_MIN) add('WARN', 'title-short', title);
  if (/khilona junction.*khilona junction/i.test(title)) add('ERROR', 'title-site-name-twice', title);

  if (!description) add('ERROR', 'description-missing');
  else if (description.length > DESC_MAX) add('WARN', 'description-long', `${description.length} chars`);
  else if (description.length < DESC_MIN) add('WARN', 'description-short', description);

  if (!noindex) {
    if (!canonical) add('ERROR', 'canonical-missing');
    else {
      const canon = new URL(canonical, target);
      const here = new URL(res.finalUrl);
      const stripQ = (u) => `${u.origin}${u.pathname.replace(/\/$/, '') || '/'}`;
      const sameHost = canon.host === here.host || canon.host === new URL(BASE).host;
      if (!sameHost) add('ERROR', 'canonical-host-mismatch', `${canonical} (served on ${here.host})`);
      if (canon.pathname !== canon.pathname.toLowerCase()) add('ERROR', 'canonical-not-lowercase', canonical);
      if (stripQ(canon) !== stripQ(here) && !entry.expectCanonicalElsewhere) add('INFO', 'canonical-elsewhere', canonical);
      if (canon.search && !/^\?page=\d+$/.test(canon.search)) add('ERROR', 'canonical-has-query', canonical);
    }
  }
  if (entry.fromSitemap && noindex) add('ERROR', 'sitemap-url-noindex', robots);

  if (h1s.length === 0) add('ERROR', 'h1-missing');
  else if (h1s.length > 1) add('ERROR', 'h1-multiple', h1s.join(' | '));

  if (!ogImage && !noindex) add('WARN', 'og-image-missing');
  if (noAlt > 0) add('WARN', 'img-alt-attribute-missing', String(noAlt));
  if (emptyAlt > 6) add('INFO', 'img-alt-empty', `${emptyAlt} of ${imgs.length}`);
  if (links < 5 && !noindex) add('WARN', 'few-internal-links', String(links));

  const types = new Set();
  let jsonLdBlocks = 0;
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    jsonLdBlocks += 1;
    try {
      collectTypes(JSON.parse(m[1]), types);
    } catch (e) {
      add('ERROR', 'jsonld-invalid', String(e.message).slice(0, 80));
    }
  }
  for (const t of expectedTypes(pathname)) if (!types.has(t)) add('WARN', 'jsonld-type-missing', t);
  if (pathname.startsWith('/products/') && types.has('Product')) {
    const block = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
      .map((m) => {
        try {
          return JSON.parse(m[1]);
        } catch {
          return null;
        }
      })
      .find((j) => j && j['@type'] === 'Product');
    if (block) {
      for (const key of ['name', 'image', 'description', 'offers']) if (!block[key]) add('ERROR', 'product-schema-field-missing', key);
      if (!block.brand) add('INFO', 'product-schema-no-brand');
      if (!block.gtin && !block.mpn) add('INFO', 'product-schema-no-identifier');
    }
  }

  return {
    url: entry.url,
    status: res.status,
    title,
    description,
    robots,
    canonical,
    h1: h1s,
    jsonLdBlocks,
    jsonLdTypes: [...types],
    images: imgs.length,
    internalLinks: links,
    findings,
  };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  let entries;
  let sitemapErrors = [];
  const explicit = opt('urls', null);
  if (explicit) {
    entries = explicit.split(',').map((u) => ({ url: u.startsWith('http') ? u : `${BASE}${u}` }));
  } else {
    const found = await discoverFromSitemap();
    if (found.error) {
      console.error(`✖ ${found.error}`);
      process.exit(STRICT ? 1 : 0);
    }
    entries = sample(found.urls.filter((u) => !u.sitemapError), MAX);
    sitemapErrors = found.urls.filter((u) => u.sitemapError);
    console.log(`Sitemap: ${found.urls.length} URLs discovered, auditing ${entries.length}`);
  }

  // Always include the always-noindex surfaces and an unknown slug to prove 404 behaviour.
  entries.push({ url: `${BASE}/search?q=car`, expectCanonicalElsewhere: true });
  entries.push({ url: `${BASE}/products/this-slug-does-not-exist-${Date.now()}`, expect404: true });
  entries.push({ url: `${BASE}/categories/this-slug-does-not-exist-${Date.now()}`, expect404: true });

  const results = [];
  for (const e of sitemapErrors) results.push({ url: e.url, status: 0, findings: [{ level: 'ERROR', code: 'sitemap-error', detail: e.sitemapError }] });
  if (!explicit) results.push(await auditMerchantFeed());
  const concurrency = 6;
  let i = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (i < entries.length) {
        const entry = entries[i++];
        try {
          const r = await auditPage(entry);
          if (entry.expect404) {
            r.findings = r.status === 404 ? [] : [{ level: 'ERROR', code: 'soft-404', detail: `expected 404, got ${r.status}` }];
          }
          if (entry.url.includes('/search') && !/noindex/i.test(r.robots ?? '')) r.findings.push({ level: 'ERROR', code: 'search-indexable' });
          results.push(r);
        } catch (e) {
          results.push({ url: entry.url, status: 0, findings: [{ level: 'ERROR', code: 'fetch-failed', detail: String(e.message) }] });
        }
      }
    }),
  );

  // Duplicates across the sample.
  const byTitle = new Map();
  const byDesc = new Map();
  for (const r of results) {
    if (r.title) byTitle.set(r.title, [...(byTitle.get(r.title) ?? []), r.url]);
    if (r.description) byDesc.set(r.description, [...(byDesc.get(r.description) ?? []), r.url]);
  }
  for (const r of results) {
    if (r.title && byTitle.get(r.title).length > 1) r.findings.push({ level: 'ERROR', code: 'title-duplicate', detail: byTitle.get(r.title).filter((u) => u !== r.url).slice(0, 3).join(', ') });
    if (r.description && byDesc.get(r.description).length > 1) r.findings.push({ level: 'WARN', code: 'description-duplicate', detail: byDesc.get(r.description).filter((u) => u !== r.url).slice(0, 3).join(', ') });
  }

  // Report.
  const counts = { ERROR: 0, WARN: 0, INFO: 0 };
  const byCode = new Map();
  for (const r of results) {
    for (const f of r.findings) {
      counts[f.level] += 1;
      byCode.set(f.code, (byCode.get(f.code) ?? 0) + 1);
    }
  }
  results.sort((a, b) => a.url.localeCompare(b.url));
  for (const r of results) {
    const bad = r.findings.filter((f) => f.level !== 'INFO');
    if (!bad.length) continue;
    console.log(`\n${r.status} ${r.url}`);
    for (const f of bad) console.log(`   ${f.level === 'ERROR' ? '✖' : '▲'} ${f.code}${f.detail ? `: ${f.detail}` : ''}`);
  }
  console.log(`\n── Summary ──────────────────────────────────────────────`);
  console.log(`Pages audited: ${results.length}   errors: ${counts.ERROR}   warnings: ${counts.WARN}   info: ${counts.INFO}`);
  for (const [code, n] of [...byCode.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${code}`);

  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ base: BASE, generatedAt: new Date().toISOString(), counts, results }, null, 2));
  if (STRICT && counts.ERROR > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
