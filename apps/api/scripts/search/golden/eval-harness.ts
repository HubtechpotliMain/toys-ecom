/**
 * The real search pipeline, wired by hand for the golden eval, on one of two
 * catalogues:
 *
 *   snapshot  the committed copy of the public catalogue + a local, throwaway
 *             Meilisearch. No database, no network. Day-to-day gate.
 *   database  a READ-ONLY database session + an isolated `kjeval_` index on
 *             the configured Meilisearch (the October 2026 method). Faithful
 *             (keywords, SKUs, admin synonyms), but it touches hosted
 *             infrastructure: run it only with the owner's go-ahead.
 *
 * Either way: the index prefix is `kjeval_` (never `products`), analytics is
 * a stub, and nothing is cached, so no eval query is ever logged as a search.
 */
import { readFileSync } from 'node:fs';
import type { ProductSearchDocument } from '../../../src/modules/search/indexing/product-document.builder';
import type { VocabularySources } from '../../../src/modules/search/engines/search-vocabulary.service';
import {
  snapshotBrands,
  snapshotSha256,
  snapshotToDocument,
  snapshotVocabularySources,
  type CatalogueSnapshot,
} from './catalogue-snapshot';
import type { GoldenQuery, Observation, ScoredProduct } from './golden-score';

export interface EvalHarness {
  label: 'snapshot' | 'database';
  engine: string;
  products: number;
  snapshotSha256: string | null;
  observe(query: GoldenQuery): Promise<Observation>;
  close(): Promise<void>;
}

const EVAL_PREFIX = 'kjeval_';

/** Index names are fixed when the search modules load: set the prefix first, then import. */
async function loadSearchModules() {
  process.env.MEILISEARCH_INDEX_PREFIX = EVAL_PREFIX;
  process.env.SEARCH_ENABLED = 'true';
  // Rollout flags default on only in development and test. The eval measures
  // the new pipeline unless a flag is set explicitly (SEARCH_HINGLISH_V2=off to measure the old one).
  process.env.NODE_ENV = 'test';
  const [gateway, synonym, indexManager, vocabulary, retrieval, ranking, search, autocomplete, constants] = await Promise.all([
    import('../../../src/modules/search/engines/search-gateway.service'),
    import('../../../src/modules/search/engines/synonym-engine.service'),
    import('../../../src/modules/search/engines/index-manager.service'),
    import('../../../src/modules/search/engines/search-vocabulary.service'),
    import('../../../src/modules/search/engines/product-retrieval.service'),
    import('../../../src/modules/search/engines/ranking-engine.service'),
    import('../../../src/modules/search/search.service'),
    import('../../../src/modules/search/engines/search-autocomplete.service'),
    import('../../../src/modules/search/search.constants'),
  ]);
  if (!constants.SEARCH_INDEXES.products.startsWith(EVAL_PREFIX)) {
    throw new Error('Refusing to run: the search modules were loaded without the kjeval_ index prefix');
  }
  return { ...gateway, ...synonym, ...indexManager, ...vocabulary, ...retrieval, ...ranking, ...search, ...autocomplete, ...constants };
}

const noCache = { get: async () => null, set: async () => undefined, invalidateAllSearch: async () => undefined };
const noAnalytics = { trackSearch: async () => undefined };
const noLock = { incr: async () => 1, del: async () => undefined };

function toScored(d: ProductSearchDocument): ScoredProduct {
  return {
    id: d.id,
    name: d.name,
    price: d.basePrice,
    ageMin: d.ageMin,
    ageMax: d.ageMax,
    categorySlug: d.categorySlug,
    subcategorySlug: d.subcategorySlug,
  };
}

type SearchFn = (q: string) => Promise<{
  products: Array<{ id: string }>;
  total: number;
  correction: { mode: 'auto' | 'suggest'; corrected: string } | null;
  relaxed: boolean;
  related: string[];
  engine: string;
  degraded: boolean;
}>;
type AutocompleteFn = (q: string) => Promise<{
  products: Array<{ id: string }>;
  categories: Array<{ name: string }>;
  total: number;
  correctedQuery: string | null;
  didYouMean: string | null;
  engine: string;
  degraded: boolean;
}>;

function observer(search: SearchFn, autocomplete: AutocompleteFn, byId: Map<string, ScoredProduct>) {
  const scored = (list: Array<{ id: string }>) =>
    list.map((p) => byId.get(p.id)).filter((p): p is ScoredProduct => p !== undefined);
  return async (query: GoldenQuery): Promise<Observation> => {
    const t0 = Date.now();
    if (query.surface === 'autocomplete') {
      const a = await autocomplete(query.q);
      return {
        total: a.total,
        products: scored(a.products),
        categoryNames: a.categories.map((c) => c.name),
        correction: a.correctedQuery
          ? { mode: 'auto', corrected: a.correctedQuery }
          : a.didYouMean
            ? { mode: 'suggest', corrected: a.didYouMean }
            : null,
        relaxed: false,
        related: [],
        engine: a.engine,
        degraded: a.degraded,
        ms: Date.now() - t0,
      };
    }
    const r = await search(query.q);
    return {
      total: r.total,
      products: scored(r.products),
      correction: r.correction ? { mode: r.correction.mode, corrected: r.correction.corrected } : null,
      relaxed: r.relaxed,
      related: r.related,
      engine: r.engine,
      degraded: r.degraded,
      ms: Date.now() - t0,
    };
  };
}

/**
 * A hosted engine is reached over the public internet. A query that errored,
 * or that the gateway's circuit breaker handed to the fallback, is asked
 * again after the breaker's cool-down, so a flaky link measures the engine
 * and not the link. A query still degraded after that is scored as failing.
 */
function retrying(observe: (query: GoldenQuery) => Promise<Observation>) {
  return async (query: GoldenQuery): Promise<Observation> => {
    for (let attempt = 1; ; attempt++) {
      try {
        const o = await observe(query);
        if (!o.degraded || attempt >= 4) return o;
        await new Promise((done) => setTimeout(done, 31_000));
      } catch (err) {
        if (attempt >= 4) throw err;
        await new Promise((done) => setTimeout(done, 5_000));
      }
    }
  };
}

// ── snapshot ───────────────────────────────────────────────────────────────

export async function createSnapshotHarness(
  snapshot: CatalogueSnapshot,
  meili: { host: string; apiKey: string; version: string },
): Promise<EvalHarness> {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(meili.host)) {
    throw new Error(`Snapshot mode only talks to a local engine, not ${meili.host}`);
  }
  const m = await loadSearchModules();
  const documents = snapshot.products.map(snapshotToDocument);
  const docById = new Map(documents.map((d) => [d.id, d]));
  const ids = documents.map((d) => d.id).sort();
  const brands = snapshotBrands(snapshot);

  const noFallback = () => {
    throw new Error('Snapshot mode has no Postgres fallback: the local engine did not answer');
  };
  const builder = {
    countVisible: async () => documents.length,
    listVisibleIds: async (afterId: string | null, limit: number) => ids.filter((id) => !afterId || id > afterId).slice(0, limit),
    build: async (wanted: string[]) => ({
      documents: wanted.map((id) => docById.get(id)).filter((d): d is ProductSearchDocument => d !== undefined),
      hidden: wanted.filter((id) => !docById.has(id)),
    }),
  };
  const repo = {
    // Admin-managed synonyms, stop words and ranking rules are not public.
    listSynonyms: async () => [],
    listStopWords: async () => [],
    listRules: async () => [],
    getTrendingQueries: async () => [],
    listTaxonomyNames: async () => [...snapshot.categories, ...snapshot.subcategories].map((t) => t.name),
  };
  const catalog = {
    listProducts: async (args: { productIds?: string[] }) => {
      if (!args.productIds) return noFallback();
      return args.productIds.map((id) => docById.get(id)).filter((d): d is ProductSearchDocument => d !== undefined);
    },
    mapToSearchViews: async (rows: ProductSearchDocument[]) => rows.map((d) => ({ id: d.id, name: d.name, slug: d.slug })),
    countProducts: async () => noFallback(),
    findAgeDimension: async () => [],
    listBrands: async () => brands,
    findBrandBySlug: async (slug: string) => brands.filter((b) => b.slug === slug),
  };

  class SnapshotVocabulary extends m.SearchVocabularyService {
    protected override async loadSources(): Promise<VocabularySources> {
      return snapshotVocabularySources(snapshot);
    }
  }

  const gateway = new m.SearchGatewayService({ searchEnabled: true, meilisearchHost: meili.host, meilisearchApiKey: meili.apiKey } as never);
  const synonyms = new m.SynonymEngineService(repo as never, gateway);
  const indexManager = new m.IndexManagerService(gateway, {} as never, {} as never, repo as never, builder as never, synonyms, noLock as never);
  const vocabulary = new SnapshotVocabulary({} as never, repo as never);
  const retrieval = new m.ProductRetrievalService(gateway, catalog as never, vocabulary);
  const ranking = new m.RankingEngineService(repo as never);
  const search = new m.SearchService(
    gateway,
    indexManager,
    noAnalytics as never,
    noCache as never,
    ranking,
    synonyms,
    catalog as never,
    retrieval,
    vocabulary,
  );
  const autocomplete = new m.SearchAutocompleteService(retrieval, vocabulary, catalog as never, noCache as never);

  const build = await indexManager.rebuildProducts();
  if (build.indexed !== documents.length) throw new Error(`Indexed ${build.indexed} of ${documents.length} snapshot products`);
  if (!(await gateway.isReady(true))) throw new Error('The local eval index is not ready');
  if (!(await vocabulary.getCorrector())) throw new Error('The spelling vocabulary could not be built from the snapshot');

  const byId = new Map(documents.map((d) => [d.id, toScored(d)]));
  return {
    label: 'snapshot',
    engine: `Meilisearch ${meili.version} (local, throwaway)`,
    products: documents.length,
    snapshotSha256: snapshotSha256(),
    observe: observer(
      (q) => search.search(q, {}, 24, 0),
      (q) => autocomplete.autocomplete(q),
      byId,
    ),
    close: async () => undefined,
  };
}

// ── database (owner go-ahead required) ─────────────────────────────────────

/** Loads KEY=value lines into the environment without ever printing them. */
function loadEnvFile(file: string) {
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && process.env[match[1]!] === undefined) process.env[match[1]!] = match[2]!.replace(/^"|"$/g, '');
  }
}

export async function createDatabaseHarness(opts: { envFile?: string; reuseIndex: boolean; cleanup: boolean }): Promise<EvalHarness> {
  if (opts.envFile) loadEnvFile(opts.envFile);
  const url = process.env.DATABASE_URL;
  const host = process.env.MEILISEARCH_HOST;
  if (!url || !host) throw new Error('DATABASE_URL and MEILISEARCH_HOST are required for --source database');

  const m = await loadSearchModules();
  const { createDatabase } = await import('@repo/database');
  const { ProductDocumentBuilder } = await import('../../../src/modules/search/indexing/product-document.builder');
  const { SearchRepository } = await import('../../../src/modules/search/search.repository');
  const { CatalogRepository } = await import('../../../src/modules/catalog/catalog.repository');

  const sep = url.includes('?') ? '&' : '?';
  const drizzle = createDatabase(`${url}${sep}default_transaction_read_only=on`, { max: 4, applicationName: 'search-golden-eval' });
  const [ro] = await drizzle.client`show default_transaction_read_only`;
  if ((ro as { default_transaction_read_only?: string })?.default_transaction_read_only !== 'on') {
    await drizzle.client.end();
    throw new Error('Database session is not read-only: aborting');
  }

  const gateway = new m.SearchGatewayService({
    searchEnabled: true,
    meilisearchHost: host.replace(/\/$/, ''),
    meilisearchApiKey: process.env.MEILISEARCH_API_KEY ?? '',
  } as never);
  const repo = new SearchRepository(drizzle as never);
  const builder = new ProductDocumentBuilder(drizzle as never);
  const synonyms = new m.SynonymEngineService(repo, gateway);
  const indexManager = new m.IndexManagerService(gateway, {} as never, {} as never, repo, builder, synonyms, noLock as never);
  const vocabulary = new m.SearchVocabularyService(drizzle as never, repo);
  const catalog = new CatalogRepository(drizzle as never, { resolveMedia: async () => new Map() } as never);
  const retrieval = new m.ProductRetrievalService(gateway, catalog, vocabulary);
  const ranking = new m.RankingEngineService(repo);
  const search = new m.SearchService(gateway, indexManager, noAnalytics as never, noCache as never, ranking, synonyms, catalog, retrieval, vocabulary);
  const autocomplete = new m.SearchAutocompleteService(retrieval, vocabulary, catalog, noCache as never);

  if (!opts.reuseIndex) await indexManager.rebuildProducts();
  if (!(await gateway.isReady(true))) throw new Error('The kjeval_ index is not ready');
  await vocabulary.getCorrector();

  const byId = new Map<string, ScoredProduct>();
  for (let cursor: string | null = null; ; ) {
    const batch = await builder.listVisibleIds(cursor, 500);
    if (!batch.length) break;
    for (const d of (await builder.build(batch)).documents) byId.set(d.id, toScored(d));
    cursor = batch[batch.length - 1]!;
    if (batch.length < 500) break;
  }

  // Which engine version answered: needed to know what the hosted engine supports.
  let version = 'unknown version';
  try {
    const res = await fetch(`${host.replace(/\/$/, '')}/version`, {
      headers: { authorization: `Bearer ${process.env.MEILISEARCH_API_KEY ?? ''}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) version = ((await res.json()) as { pkgVersion?: string }).pkgVersion ?? version;
  } catch {
    /* the version is a label, not a requirement */
  }

  return {
    label: 'database',
    engine: `Meilisearch ${version} (hosted, kjeval_ index) + read-only database`,
    products: byId.size,
    snapshotSha256: null,
    observe: retrying(
      observer(
        (q) => search.search(q, {}, 24, 0),
        (q) => autocomplete.autocomplete(q),
        byId,
      ),
    ),
    close: async () => {
      if (opts.cleanup) {
        for (const uid of await gateway.listIndexUids()) if (uid.startsWith(EVAL_PREFIX)) await gateway.deleteIndexIfExists(uid);
      }
      await drizzle.client.end();
    },
  };
}
