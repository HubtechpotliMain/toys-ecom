import { Injectable, Logger } from '@nestjs/common';
import { CatalogRepository } from '../../catalog/catalog.repository';
import { SEARCH_INDEXES, SORT_TO_MEILI, type SearchFilters } from '../search.constants';
import { buildMeiliFilter } from '../text/search-filter';
import { SearchGatewayService, SearchUnavailableError } from './search-gateway.service';
import { SearchVocabularyService } from './search-vocabulary.service';

export type SearchEngineName = 'meilisearch' | 'database';

export interface RetrievalRequest {
  /** Text to match; '' is a filter-only ("toys under 500") search. */
  text: string;
  filters: SearchFilters;
  limit: number;
  offset: number;
  /** Ask for category facets (results page, autocomplete). */
  facets?: boolean;
  /**
   * Default requires every word. `frequency` relaxes a multi-word query by
   * dropping words no product has first, then the most common ones; `last`
   * (the pre-Nov-2026 relaxed pass) drops words from the end. Ignored by the
   * Postgres fallback.
   */
  matchingStrategy?: 'all' | 'last' | 'frequency';
  /**
   * Match the last word as a prefix (default true — right for as-you-type).
   * A submitted search is made of finished words: "car" should not match
   * "Cartoon", nor "lego" "Legendary".
   */
  prefixLastWord?: boolean;
  /**
   * Order the whole result strictly by the requested sort (see `sortedStrictly`).
   * Without it the engine applies a sort only inside each relevance tier.
   */
  strictSort?: boolean;
}

/** Most matches a strict sort will pull to order them itself; beyond it the engine order stands. */
export const STRICT_SORT_WINDOW = 1000;

/** Order hits by `field:asc` / `field:desc` rules; equal hits keep the order the engine gave them (relevance). */
export function sortHits<T extends Record<string, unknown>>(hits: T[], rules: string[]): T[] {
  const specs = rules.map((r) => {
    const [field, dir] = r.split(':');
    return { field: field!, sign: dir === 'desc' ? -1 : 1 };
  });
  const value = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : null);
  return hits
    .map((hit, index) => ({ hit, index }))
    .sort((a, b) => {
      for (const { field, sign } of specs) {
        const x = value(a.hit[field]);
        const y = value(b.hit[field]);
        if (x === y) continue;
        // A product with no value for the field goes last, whichever way the sort runs.
        if (x === null) return 1;
        if (y === null) return -1;
        return (x - y) * sign;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.hit);
}

export interface RetrievalResult {
  ids: string[];
  total: number;
  engine: SearchEngineName;
  /** Meilisearch is configured but could not answer; results came from the fallback. */
  degraded: boolean;
  processingTimeMs: number;
  /** slug → count, merged over category and subcategory facets. */
  categoryCounts: Record<string, number>;
  brandCounts: Record<string, number>;
}

/**
 * One question — "which product ids match, in what order, how many" — answered
 * by Meilisearch when it is ready and by Postgres otherwise. Everything above
 * this layer (spelling, intent, hydration, analytics) is engine-agnostic.
 *
 * The fallback is bounded: it only ever runs the same paginated, LIMITed
 * listing query the category pages use, never an unrestricted scan, and the
 * gateway's circuit breaker keeps an outage from costing every request a
 * timeout before falling back.
 */
@Injectable()
export class ProductRetrievalService {
  private readonly logger = new Logger(ProductRetrievalService.name);
  private lastDegradedLog = 0;

  constructor(
    private readonly gateway: SearchGatewayService,
    private readonly catalog: CatalogRepository,
    private readonly vocabulary: SearchVocabularyService,
  ) {}

  async retrieve(req: RetrievalRequest): Promise<RetrievalResult> {
    if (this.gateway.enabled && (await this.gateway.isReady())) {
      try {
        return await this.fromMeilisearch(req);
      } catch (err) {
        if (!(err instanceof SearchUnavailableError)) throw err;
        this.logDegraded(err);
        return { ...(await this.fromDatabase(req)), degraded: true };
      }
    }
    // Configured but not ready (empty index, circuit open) is degraded too —
    // operators need to see it; a deliberately disabled engine is not.
    return { ...(await this.fromDatabase(req)), degraded: this.gateway.enabled };
  }

  private logDegraded(err: SearchUnavailableError) {
    // One line per minute is enough to page on; one per request would flood.
    if (Date.now() - this.lastDegradedLog < 60_000) return;
    this.lastDegradedLog = Date.now();
    this.logger.warn(`Search served from Postgres fallback: ${err.reason} — ${err.message}`);
  }

  private async fromMeilisearch(req: RetrievalRequest): Promise<RetrievalResult> {
    const sort = req.filters.sort && req.filters.sort !== 'relevance' ? SORT_TO_MEILI[req.filters.sort] : undefined;
    // Meilisearch treats the last word as a prefix unless the query ends in a space.
    const q = req.prefixLastWord === false && req.text ? `${req.text} ` : req.text;
    if (sort && req.strictSort) {
      const strict = await this.sortedStrictly(req, sort, q);
      if (strict) return strict;
    }
    const result = await this.gateway.search(SEARCH_INDEXES.products, q, {
      filter: buildMeiliFilter(req.filters),
      limit: req.limit,
      offset: req.offset,
      sort,
      matchingStrategy: req.matchingStrategy ?? 'all',
      facets: req.facets ? ['categorySlug', 'subcategorySlug', 'brandSlug'] : undefined,
      attributesToRetrieve: ['id'],
    });
    const fd = result.facetDistribution;
    return {
      ids: result.hits.map((h) => h.id),
      total: result.total,
      engine: 'meilisearch',
      degraded: false,
      processingTimeMs: result.processingTimeMs,
      categoryCounts: { ...(fd.categorySlug ?? {}), ...(fd.subcategorySlug ?? {}) },
      brandCounts: fd.brandSlug ?? {},
    };
  }

  /**
   * "Price: low to high" must be in price order. Meilisearch applies a sort
   * only after its relevance rules (words, typo, proximity, attribute), so on
   * a two-word query the cheapest product could sit below a dearer one whose
   * words were closer together: "sasta rc car" listed a Rs 806 car among the
   * first five while cheaper ones followed. The catalogue is small, so read
   * every match once (ids and the sort fields only) and order them here.
   * Returns null when there are more matches than the window, and the caller
   * keeps the engine order rather than sort a part of the list.
   */
  private async sortedStrictly(req: RetrievalRequest, sort: string[], q: string): Promise<RetrievalResult | null> {
    const fields = sort.map((rule) => rule.split(':')[0]!);
    const result = await this.gateway.search(SEARCH_INDEXES.products, q, {
      filter: buildMeiliFilter(req.filters),
      limit: STRICT_SORT_WINDOW,
      offset: 0,
      sort,
      matchingStrategy: req.matchingStrategy ?? 'all',
      facets: req.facets ? ['categorySlug', 'subcategorySlug', 'brandSlug'] : undefined,
      attributesToRetrieve: ['id', ...fields],
    });
    // The engine's total is an estimate and can run above the true count, so
    // judge by what came back: a full window means there may be more.
    if (result.hits.length >= STRICT_SORT_WINDOW) return null;
    const ordered = sortHits(result.hits, sort);
    const fd = result.facetDistribution;
    return {
      ids: ordered.slice(req.offset, req.offset + req.limit).map((h) => h.id),
      total: ordered.length,
      engine: 'meilisearch',
      degraded: false,
      processingTimeMs: result.processingTimeMs,
      categoryCounts: { ...(fd.categorySlug ?? {}), ...(fd.subcategorySlug ?? {}) },
      brandCounts: fd.brandSlug ?? {},
    };
  }

  private async fromDatabase(req: RetrievalRequest): Promise<RetrievalResult> {
    const started = Date.now();
    const f = req.filters;
    let categoryId = f.categoryId;
    let subcategoryId: string | undefined;
    if (!categoryId && f.categorySlug) {
      const taxonomy = await this.vocabulary.taxonomy();
      const hit = taxonomy.bySlug.get(f.categorySlug);
      if (!hit) return emptyDb(started);
      if (hit.kind === 'category') categoryId = hit.id;
      else subcategoryId = hit.id;
    }
    let brandId = f.brandId;
    if (!brandId && f.brandSlug) {
      const [brand] = await this.catalog.findBrandBySlug(f.brandSlug);
      if (!brand) return emptyDb(started);
      brandId = brand.id;
    }
    const age =
      f.ageMin !== undefined && f.ageMax !== undefined
        ? { ageSlug: f.ageSlug, ageMinMonths: f.ageMin, ageMaxMonths: f.ageMax }
        : {};
    const common = {
      q: req.text || undefined,
      categoryId,
      subcategoryId,
      brandId,
      minPrice: f.minPrice,
      maxPrice: f.maxPrice,
      inStockOnly: f.inStock === true,
      ...age,
    };
    const sort = DB_SORT[f.sort ?? 'relevance'];
    const [rows, count] = await Promise.all([
      this.catalog.listProducts({ ...common, sort, limit: req.limit, offset: req.offset }),
      this.catalog.countProducts(common),
    ]);
    return {
      ids: rows.map((r) => r.id),
      total: Number(count[0]?.count ?? 0),
      engine: 'database',
      degraded: false,
      processingTimeMs: Date.now() - started,
      categoryCounts: {},
      brandCounts: {},
    };
  }
}

/** Search sorts → the listing sorts CatalogRepository understands. */
const DB_SORT: Record<string, string | undefined> = {
  relevance: undefined,
  popularity: 'popular',
  newest: undefined,
  price_asc: 'price_asc',
  price_desc: 'price_desc',
  rating: 'rating',
  trending: 'popular',
  discount: 'discount',
};

function emptyDb(started: number): RetrievalResult {
  return {
    ids: [],
    total: 0,
    engine: 'database',
    degraded: false,
    processingTimeMs: Date.now() - started,
    categoryCounts: {},
    brandCounts: {},
  };
}
