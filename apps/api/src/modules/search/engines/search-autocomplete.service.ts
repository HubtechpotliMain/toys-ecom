import { Injectable, Optional } from '@nestjs/common';
import type { SearchView } from '@repo/types';
import { CatalogRepository } from '../../catalog/catalog.repository';
import { MetricsEngineService } from '../../performance/engines/metrics-engine.service';
import { hashKey, isJunkQuery, normalizeQuery } from '../text/search-normalize';
import { applyCorrection, planQuery } from '../text/query-plan';
import { HIGH_CONFIDENCE } from '../text/spell-corrector';
import { isBlockedQuery } from '../text/curated-synonyms';
import { relatedFor } from '../search-recovery';
import { rewriteHindiScript } from '../text/hindi-lexicon';
import { flagEnabled } from '../../../common/utils/feature-flags';
import { ProductRetrievalService, type RetrievalResult, type SearchEngineName } from './product-retrieval.service';
import { SearchCacheService } from './search-cache.service';
import { isMeaningfulBrand, SearchVocabularyService } from './search-vocabulary.service';

const PRODUCT_LIMIT = 6;
const CATEGORY_LIMIT = 3;
const BRAND_LIMIT = 2;
const QUERY_LIMIT = 5;
const CACHE_TTL_S = 60;
/** Words that join or describe, never the thing itself: a phrase containing one is not a search suggestion. */
export const PHRASE_STOP = new Set([
  'for', 'the', 'and', 'with', 'kids', 'kid', 'children', 'child', 'boys', 'girls', 'boy', 'girl', 'baby', 'babies',
  'years', 'year', 'old', 'age', 'ages', 'above', 'plus', 'pcs', 'pack', 'piece', 'pieces', 'new', 'best', 'inch', 'inches',
  'multicolor', 'multicolour', 'color', 'colour', 'colors', 'colours', 'assorted', 'random', 'gift', 'gifts', 'toddlers', 'toddler',
  'your', 'toy', 'toys', 'set', 'light', 'lights', 'music', 'sound', 'sounds', 'led', 'super', 'mini', 'big', 'small', 'large',
]);

export interface AutocompleteResponse {
  query: string;
  /** Suggestions shown are for this spelling ("Showing suggestions for …"). */
  correctedQuery: string | null;
  /** A less certain correction, offered but not applied. */
  didYouMean: string | null;
  queries: string[];
  categories: Array<{ name: string; href: string; count: number; kind: 'category' | 'subcategory' }>;
  brands: Array<{ name: string; slug: string; href: string }>;
  products: SearchView[];
  total: number;
  engine: SearchEngineName;
  degraded: boolean;
}

/**
 * Search-as-you-type. Separate from the results search on purpose:
 *
 * - It never logs a "search" — the old dropdown called the full /search
 *   endpoint on every debounced keystroke, so analytics recorded "R", "Dro"
 *   and "Soft t" as searches and trending suggestions were built from them.
 * - One engine round-trip for products + facet-derived categories/brands,
 *   then one small Postgres hydration (prices are never read from the index).
 * - Responses are cached briefly by normalised prefix; most keystrokes on a
 *   busy store repeat someone else's.
 */
@Injectable()
export class SearchAutocompleteService {
  constructor(
    private readonly retrieval: ProductRetrievalService,
    private readonly vocabulary: SearchVocabularyService,
    private readonly catalog: CatalogRepository,
    private readonly cache: SearchCacheService,
    @Optional() private readonly perfMetrics?: MetricsEngineService,
  ) {}

  async autocomplete(raw: string, opts: { visitorId?: string; hinglishV2?: boolean } = {}): Promise<AutocompleteResponse> {
    const started = Date.now();
    const query = normalizeQuery(raw);
    const hinglishV2 = opts.hinglishV2 ?? flagEnabled('SEARCH_HINGLISH_V2', opts.visitorId);
    // Hindi script is read into Latin letters first, so the checks below see what will be searched.
    const latin = hinglishV2 ? rewriteHindiScript(query).text : query;
    if (isJunkQuery(raw) || isJunkQuery(query) || isBlockedQuery(query) || isBlockedQuery(latin)) return this.empty(query);

    const key = hashKey(['ac4', query.toLowerCase(), hinglishV2]);
    const cached = await this.cache.get<AutocompleteResponse>('autocomplete', key).catch(() => null);
    if (cached) return cached;

    const corrector = await this.vocabulary.getCorrector().catch(() => null);
    const plan = planQuery(query, {}, corrector, { hinglishV2, typing: true });
    const run = (text: string) =>
      this.retrieval.retrieve({ text, filters: plan.filters, limit: PRODUCT_LIMIT, offset: 0, facets: true });

    let correctedQuery: string | null = null;
    let didYouMean: string | null = null;
    let result: RetrievalResult = await run(plan.text);
    const c = plan.correction;
    if (c && result.total === 0) {
      const alt = await run(c.corrected!);
      if (alt.total > 0) {
        if (c.confidence >= HIGH_CONFIDENCE) {
          result = alt;
          correctedQuery = applyCorrection(plan.latin, c);
        } else {
          didYouMean = applyCorrection(plan.latin, c);
        }
      }
    }

    const completionPrefix = (correctedQuery ?? plan.latin).toLowerCase();
    const [products, taxonomy, queries, brandRows] = await Promise.all([
      this.hydrate(result.ids),
      this.vocabulary.taxonomy(),
      this.vocabulary.completeQuery(completionPrefix, QUERY_LIMIT).catch(() => []),
      Object.keys(result.brandCounts).length ? this.catalog.listBrands().catch(() => []) : Promise.resolve([]),
    ]);

    let categories = Object.entries(result.categoryCounts)
      .map(([slug, count]) => {
        const t = taxonomy.bySlug.get(slug);
        return t ? { name: t.name, href: t.href, count, kind: t.kind } : null;
      })
      .filter((v): v is NonNullable<typeof v> => v !== null)
      // Prefer the narrower subcategory when it holds most of the matches.
      .sort((a, b) => b.count - a.count || (a.kind === 'subcategory' ? -1 : 1))
      .slice(0, CATEGORY_LIMIT);
    if (!categories.length) {
      const q = (correctedQuery ?? plan.text).toLowerCase();
      categories = q
        ? taxonomy.list
            .filter((t) => t.name.toLowerCase().includes(q))
            .slice(0, CATEGORY_LIMIT)
            .map((t) => ({ name: t.name, href: t.href, count: 0, kind: t.kind }))
        : [];
    }

    // The log of past searches is thin (and empty for a new shop): complete
    // from the catalogue's own two-word product names too ("ted" → "teddy bear").
    const phrases =
      hinglishV2 && corrector && result.total > 0
        ? corrector.completePhrases(completionPrefix, QUERY_LIMIT, (w) => PHRASE_STOP.has(w))
        : [];

    const brandBySlug = new Map(brandRows.map((b) => [b.slug, b]));
    const brands = Object.entries(result.brandCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([slug]) => brandBySlug.get(slug))
      .filter((b): b is NonNullable<typeof b> => !!b && b.isActive && isMeaningfulBrand(b.name))
      // Only brands the shopper is actually typing — a brand that merely
      // shares products with the query is noise in a 2-row slot.
      .filter((b) => b.name.toLowerCase().includes(plan.text.toLowerCase().split(' ')[0] ?? ''))
      .slice(0, BRAND_LIMIT)
      .map((b) => ({ name: b.name, slug: b.slug, href: `/brands/${b.slug}` }));

    // Nothing matched a brand the store does not carry ("hotwheels"): offer
    // the closest thing it does carry as a search, rather than an empty panel.
    const related = result.total === 0 ? relatedFor(c?.corrected ?? plan.text, plan.hinglishV2) : [];

    const response: AutocompleteResponse = {
      query,
      correctedQuery,
      didYouMean,
      queries: [...new Set([...queries, ...phrases, ...related])].filter((q) => q !== query.toLowerCase()).slice(0, QUERY_LIMIT),
      categories,
      brands,
      products,
      total: result.total,
      engine: result.engine,
      degraded: result.degraded,
    };
    this.perfMetrics?.recordLatency('autocomplete_latency', Date.now() - started);
    if (!response.degraded) await this.cache.set('autocomplete', key, response, CACHE_TTL_S).catch(() => undefined);
    return response;
  }

  /**
   * The pre-existing `/search/suggestions` contract, still used by the mobile
   * app. Previously its product labels were always empty strings: the index
   * only returns ids, and the code read `name` off the hit.
   */
  async legacySuggestions(raw: string, limit: number) {
    const ac = await this.autocomplete(raw);
    const suggestions = [
      ...ac.products.map((p) => ({ type: 'product' as const, id: p.id, label: p.name, slug: p.slug })),
      ...ac.categories.map((c) => ({
        type: 'category' as const,
        id: c.href,
        label: c.name,
        slug: c.href.split('/').pop() ?? '',
      })),
      ...ac.brands.map((b) => ({ type: 'brand' as const, id: b.slug, label: b.name, slug: b.slug })),
    ].slice(0, Math.min(Math.max(limit, 1), 20));
    const popular = await this.vocabulary.popularQueries().catch(() => []);
    return { suggestions, trending: popular.slice(0, 5).map((p) => p.query) };
  }

  private async hydrate(ids: string[]) {
    if (!ids.length) return [];
    const rank = new Map(ids.map((id, i) => [id, i]));
    const rows = (await this.catalog.listProducts({ productIds: ids, limit: ids.length, offset: 0 })).sort(
      (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
    );
    return this.catalog.mapToSearchViews(rows);
  }

  private empty(query: string): AutocompleteResponse {
    return {
      query,
      correctedQuery: null,
      didYouMean: null,
      queries: [],
      categories: [],
      brands: [],
      products: [],
      total: 0,
      engine: 'database',
      degraded: false,
    };
  }
}
