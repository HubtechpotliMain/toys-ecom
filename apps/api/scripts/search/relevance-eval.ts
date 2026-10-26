/**
 * Offline relevance + latency evaluation for product search.
 *
 *   pnpm --filter @toy-ecom/api exec tsx scripts/search/relevance-eval.ts [--reuse-index] [--baseline] [--cleanup] [--out <file.json>]
 *
 * - Reads DATABASE_URL / MEILISEARCH_HOST / MEILISEARCH_API_KEY from the
 *   environment (or the repo-root .env). The database session is forced
 *   read-only and verified before anything runs.
 * - Builds every visible product into an ISOLATED index (prefix `kjeval_`,
 *   never `products`), through the same document builder, settings and
 *   zero-downtime rebuild the API uses, then runs every labelled query
 *   through the real SearchService pipeline (intent, spelling, synonyms,
 *   relaxation, hydration).
 * - `--baseline` additionally scores the pre-change Postgres search query
 *   (what production answers with today) on the same queries, read-only.
 * - `--cleanup` deletes the kjeval_ indexes afterwards.
 *
 * Queries are synthetic and labelled by predicate (relevance-queries.ts).
 * Results are measurements of THIS run, not production analytics.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const opt = (f: string) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};

function loadRootEnv() {
  try {
    const text = readFileSync(resolve(__dirname, '../../../../.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^"|"$/g, '');
    }
  } catch {
    /* environment only */
  }
}

function pct(values: number[], p: number) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!;
}

async function main() {
  loadRootEnv();
  // Must be set before any search module is imported: index uids are fixed at load.
  process.env.MEILISEARCH_INDEX_PREFIX = 'kjeval_';
  process.env.SEARCH_ENABLED = 'true';

  const { createDatabase } = await import('@repo/database');
  const { SearchGatewayService } = await import('../../src/modules/search/engines/search-gateway.service');
  const { ProductDocumentBuilder } = await import('../../src/modules/search/indexing/product-document.builder');
  const { SynonymEngineService } = await import('../../src/modules/search/engines/synonym-engine.service');
  const { IndexManagerService } = await import('../../src/modules/search/engines/index-manager.service');
  const { SearchRepository } = await import('../../src/modules/search/search.repository');
  const { SearchVocabularyService } = await import('../../src/modules/search/engines/search-vocabulary.service');
  const { ProductRetrievalService } = await import('../../src/modules/search/engines/product-retrieval.service');
  const { RankingEngineService } = await import('../../src/modules/search/engines/ranking-engine.service');
  const { SearchService } = await import('../../src/modules/search/search.service');
  const { SearchAutocompleteService } = await import('../../src/modules/search/engines/search-autocomplete.service');
  const { CatalogRepository } = await import('../../src/modules/catalog/catalog.repository');
  const { SEARCH_INDEXES } = await import('../../src/modules/search/search.constants');
  const { QUERIES } = await import('./relevance-queries');

  const url = process.env.DATABASE_URL!;
  const host = process.env.MEILISEARCH_HOST!;
  if (!url || !host) throw new Error('DATABASE_URL and MEILISEARCH_HOST are required');
  if (!SEARCH_INDEXES.products.startsWith('kjeval_')) throw new Error('refusing to run without the kjeval_ prefix');

  const sep = url.includes('?') ? '&' : '?';
  const drizzle = createDatabase(`${url}${sep}default_transaction_read_only=on`, { max: 4, applicationName: 'search-eval' });
  const [ro] = await drizzle.client`show default_transaction_read_only`;
  if ((ro as { default_transaction_read_only?: string })?.default_transaction_read_only !== 'on') {
    throw new Error('Database session is not read-only — aborting');
  }

  const config = {
    searchEnabled: true,
    meilisearchHost: host.replace(/\/$/, ''),
    meilisearchApiKey: process.env.MEILISEARCH_API_KEY ?? '',
  };
  const gateway = new SearchGatewayService(config as never);
  const repo = new SearchRepository(drizzle as never);
  const builder = new ProductDocumentBuilder(drizzle as never);
  const synonyms = new SynonymEngineService(repo, gateway);
  const lock = { incr: async () => 1, del: async () => undefined };
  const indexManager = new IndexManagerService(gateway, {} as never, {} as never, repo, builder, synonyms, lock as never);
  const vocabulary = new SearchVocabularyService(drizzle as never, repo);
  const catalog = new CatalogRepository(drizzle as never, { resolveMedia: async () => new Map() } as never);
  const retrieval = new ProductRetrievalService(gateway, catalog, vocabulary);
  const ranking = new RankingEngineService(repo);
  const noCache = { get: async () => null, set: async () => undefined, invalidateAllSearch: async () => undefined };
  const noAnalytics = { trackSearch: async () => undefined };
  const search = new SearchService(
    gateway,
    indexManager,
    noAnalytics as never,
    noCache as never,
    ranking,
    synonyms,
    catalog,
    retrieval,
    vocabulary,
  );

  const autocomplete = new SearchAutocompleteService(retrieval, vocabulary, catalog, noCache as never);

  // ── Index ────────────────────────────────────────────────────────────────
  let build: { indexed: number; expected: number; durationMs: number } | null = null;
  if (!flag('--reuse-index')) {
    build = await indexManager.rebuildProducts();
    process.stdout.write(`indexed ${build.indexed}/${build.expected} products into ${SEARCH_INDEXES.products} in ${build.durationMs}ms\n`);
  }
  if (!(await gateway.isReady(true))) throw new Error('eval index is not ready');

  // Labels need every document.
  const docs: Array<Awaited<ReturnType<typeof builder.build>>['documents'][number]> = [];
  for (let cursor: string | null = null; ; ) {
    const ids = await builder.listVisibleIds(cursor, 500);
    if (!ids.length) break;
    docs.push(...(await builder.build(ids)).documents);
    cursor = ids[ids.length - 1]!;
    if (ids.length < 500) break;
  }
  const byId = new Map(docs.map((d) => [d.id, d]));

  // Model-number queries from real SKUs (labels: exactly that product).
  const skuQueries = docs
    .filter((d) => d.skus.some((s) => /[a-z]/i.test(s) && /\d/.test(s)))
    .slice(0, 4)
    .map((d) => ({ q: d.skus.find((s) => /\d/.test(s))!, kind: 'identifier' as const, id: d.id }));

  type Row = {
    q: string;
    kind: string;
    total: number;
    relevantInCatalog: number;
    top5: string[];
    hit5: boolean | null;
    p5: number | null;
    top1: boolean | null;
    correction: string | null;
    correctionOk: boolean | null;
    relaxed: boolean;
    related: string[];
    pass: boolean;
    engineMs: number;
    engine: string;
    degraded: boolean;
    serviceMs: number;
  };
  const rows: Row[] = [];

  const score = (
    q: string,
    kind: string,
    ids: string[],
    total: number,
    rel: ((id: string) => boolean) | null,
    relevantInCatalog: number,
  ) => {
    const top5 = ids.slice(0, 5);
    if (kind === 'negative') return { top5, hit5: null, p5: null, top1: null, pass: total === 0 };
    const relTop = top5.filter((id) => rel!(id)).length;
    const hit5 = relTop > 0;
    const p5 = relevantInCatalog ? relTop / Math.min(5, relevantInCatalog) : null;
    return { top5, hit5, p5, top1: ids.length ? rel!(ids[0]!) : false, pass: hit5 };
  };

  // Warm the vocabulary so the first query's latency is not the build.
  await vocabulary.getCorrector();

  const all = [
    ...QUERIES.map((x) => ({ ...x, id: undefined as string | undefined })),
    ...skuQueries.map((s) => ({ q: s.q, kind: s.kind, relevant: undefined, expectCorrection: undefined, id: s.id })),
  ];
  for (const item of all) {
    const rel = item.id
      ? (id: string) => id === item.id
      : item.relevant
        ? (id: string) => {
            const d = byId.get(id);
            return !!d && item.relevant!(d);
          }
        : null;
    const relevantInCatalog = item.id ? 1 : item.relevant ? docs.filter((d) => item.relevant!(d)).length : 0;
    const t0 = Date.now();
    // Partial words are what people type into the dropdown: score them on
    // autocomplete (prefix matching), everything else on the results page.
    // The evaluator talks to Railway over the public internet: retry a query
    // that errored or was answered by the fallback (circuit open) so a
    // flaky link measures the engine, not the link.
    const attempt = () =>
      item.kind === 'partial'
        ? autocomplete.autocomplete(item.q).then((a) => ({
            ...a,
            correction: a.correctedQuery ? { mode: 'auto' as const, corrected: a.correctedQuery } : null,
            relaxed: false,
            related: [] as string[],
            processingTimeMs: 0,
          }))
        : search.search(item.q, {}, 24, 0);
    let res: Awaited<ReturnType<typeof attempt>> | null = null;
    let retries = 0;
    for (let i = 0; i < 4 && !res; i++) {
      try {
        const r = await attempt();
        if (r.degraded && i < 3) {
          retries++;
          await new Promise((w) => setTimeout(w, 31_000));
          continue;
        }
        res = r;
      } catch (err) {
        if (i === 3) throw err;
        retries++;
        await new Promise((w) => setTimeout(w, 5_000));
      }
    }
    if (!res) throw new Error(`no answer for ${item.q}`);
    const serviceMs = retries ? -1 : Date.now() - t0;
    const ids = res.products.map((p) => p.id);
    const s = score(item.q, item.kind, ids, res.total, rel, relevantInCatalog);
    const corrected = res.correction?.corrected ?? null;
    rows.push({
      q: item.q,
      kind: item.kind,
      total: res.total,
      relevantInCatalog,
      ...s,
      correction: res.correction ? `${res.correction.mode}:${corrected}` : null,
      correctionOk: item.expectCorrection ? !!corrected && corrected.toLowerCase().includes(item.expectCorrection) : null,
      relaxed: res.relaxed,
      // A negative passes when nothing is shown, or when the shopper is told
      // plainly that the store does not carry it (related suggestion).
      ...(item.kind === 'negative' ? { pass: res.total === 0 || res.related.length > 0 } : {}),
      related: res.related,
      engineMs: (res as { processingTimeMs?: number }).processingTimeMs ?? 0,
      engine: res.engine,
      degraded: res.degraded,
      serviceMs,
    });
  }

  // ── Baseline: what production answers today ─────────────────────────────
  // Production search runs the Postgres fallback (its Meilisearch has no
  // products index). This replays that exact query — the pre-change
  // textSearchCond + relevanceRank — read-only, instead of calling the live
  // API, which would write every synthetic query into production analytics.
  const baseline: Array<{ q: string; kind: string; total: number; pass: boolean; hit5: boolean | null; ms: number }> = [];
  if (flag('--baseline')) {
    const sql = drizzle.client;
    for (const item of all) {
      const rel = item.id ? (id: string) => id === item.id : item.relevant ? (id: string) => { const d = byId.get(id); return !!d && item.relevant!(d); } : null;
      const q = item.q.trim();
      const pattern = `%${q}%`;
      const term = q.toLowerCase();
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wholeWord = `\\m(${escaped}|${escaped.replace(/s$/, '')}s?)\\M`;
      const t0 = Date.now();
      const found = await sql<Array<{ id: string; total: number }>>`
        select p.id, count(*) over ()::int as total
          from products p
         where p.deleted_at is null and p.is_active = true
           and (p.name ilike ${pattern} or exists (
                 select 1 from product_search_meta psm where psm.product_id = p.id
                   and (psm.keywords::text ilike ${pattern} or psm.synonyms::text ilike ${pattern} or psm.hidden_keywords::text ilike ${pattern})))
         order by case when p.name ~* ${wholeWord} then 0 when p.name ilike ${pattern} then 1 else 2 end, p.created_at desc
         limit 24`;
      const ms = Date.now() - t0;
      const ids = found.map((r) => r.id);
      const total = found[0]?.total ?? 0;
      const s = score(item.q, item.kind, ids, total, rel, 0);
      baseline.push({ q: item.q, kind: item.kind, total, pass: s.pass, hit5: s.hit5, ms });
    }
  }

  // ── Report ───────────────────────────────────────────────────────────────
  const kinds = [...new Set(rows.map((r) => r.kind))];
  const summarize = (list: Row[]) => {
    const positive = list.filter((r) => r.kind !== 'negative');
    const negative = list.filter((r) => r.kind === 'negative');
    const p5 = positive.map((r) => r.p5).filter((v): v is number => v != null);
    const typo = list.filter((r) => r.correctionOk !== null);
    return {
      queries: list.length,
      hitAt5: positive.length ? positive.filter((r) => r.hit5).length / positive.length : null,
      precisionAt5: p5.length ? p5.reduce((a, b) => a + b, 0) / p5.length : null,
      top1: positive.length ? positive.filter((r) => r.top1).length / positive.length : null,
      zeroResultRate: positive.length ? positive.filter((r) => r.total === 0).length / positive.length : null,
      negativesCorrectlyEmpty: negative.length ? negative.filter((r) => r.pass).length / negative.length : null,
      correctionAccuracy: typo.length ? typo.filter((r) => r.correctionOk).length / typo.length : null,
    };
  };
  const byKind = Object.fromEntries(kinds.map((k) => [k, summarize(rows.filter((r) => r.kind === k))]));
  const overall = summarize(rows);
  const engines = rows.reduce<Record<string, number>>((acc, r) => ((acc[`${r.engine}${r.degraded ? ":degraded" : ""}`] = (acc[`${r.engine}${r.degraded ? ":degraded" : ""}`] ?? 0) + 1), acc), {});
  const latency = {
    engineMs: { p50: pct(rows.map((r) => r.engineMs), 50), p95: pct(rows.map((r) => r.engineMs), 95) },
    serviceMs: { p50: pct(rows.map((r) => r.serviceMs).filter((v) => v >= 0), 50), p95: pct(rows.map((r) => r.serviceMs).filter((v) => v >= 0), 95) },
  };
  const baselineSummary = baseline.length
    ? {
        hitAt5:
          baseline.filter((b) => b.kind !== 'negative' && b.hit5).length / baseline.filter((b) => b.kind !== 'negative').length,
        zeroResultRate:
          baseline.filter((b) => b.kind !== 'negative' && b.total === 0).length / baseline.filter((b) => b.kind !== 'negative').length,
        negativesCorrectlyEmpty:
          baseline.filter((b) => b.kind === 'negative' && b.pass).length / Math.max(1, baseline.filter((b) => b.kind === 'negative').length),
        latencyMs: { p50: pct(baseline.map((b) => b.ms), 50), p95: pct(baseline.map((b) => b.ms), 95) },
        byKind: Object.fromEntries(
          kinds.map((k) => {
            const list = baseline.filter((b) => b.kind === k);
            return [k, { hitAt5: k === 'negative' ? null : list.filter((b) => b.hit5).length / Math.max(1, list.length), pass: list.filter((b) => b.pass).length / Math.max(1, list.length) }];
          }),
        ),
      }
    : null;

  const report = {
    ranAt: new Date().toISOString(),
    environment: {
      engine: 'Meilisearch (Railway) via public HTTPS from the evaluator machine — NOT same-region',
      index: SEARCH_INDEXES.products,
      products: docs.length,
      build,
    },
    engines,
    overall,
    byKind,
    latency,
    baseline: baselineSummary,
    failures: rows.filter((r) => !r.pass).map((r) => ({ q: r.q, kind: r.kind, total: r.total, correction: r.correction, related: r.related, relaxed: r.relaxed })),
    rows,
    baselineRows: baseline,
  };
  const out = opt('--out');
  if (out) writeFileSync(out, JSON.stringify(report, null, 1));
  process.stdout.write(`${JSON.stringify({ engines, overall, byKind, latency, baseline: baselineSummary, failures: report.failures }, null, 1)}\n`);

  if (flag('--cleanup')) {
    for (const uid of await gateway.listIndexUids()) if (uid.startsWith('kjeval_')) await gateway.deleteIndexIfExists(uid);
    process.stdout.write('kjeval_ indexes deleted\n');
  }
  await drizzle.client.end();
}

main().catch((err) => {
  // Drizzle wraps driver errors; the cause is the useful part.
  const first = err instanceof Error ? err.message.split(/\r?\n/)[0] : String(err);
  console.error(first, String((err as { cause?: unknown })?.cause ?? ''));
  process.exit(1);
});
