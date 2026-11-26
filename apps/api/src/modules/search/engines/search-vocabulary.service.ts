import { Inject, Injectable, Logger } from '@nestjs/common';
import { brands, categories, createDatabase, productSearchMeta, products, subcategories } from '@repo/database';
import { and, eq, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../../common/constants';
import { SearchRepository } from '../search.repository';
import { curatedPhrases, toStringList } from '../text/curated-synonyms';
import { isJunkQuery, normalizeQuery, tokenize } from '../text/search-normalize';
import { SpellCorrector, type VocabularyEntry } from '../text/spell-corrector';

/** Rebuilt at most this often; catalogue vocabulary moves slowly. */
const REFRESH_MS = 15 * 60_000;
/** Brand names that say nothing about a product — never suggested, never "corrected" to. */
const NON_BRANDS = new Set(['generic', 'khilona junction', 'unbranded', 'no brand', 'others', 'other']);

export function isMeaningfulBrand(name: string | null | undefined): boolean {
  return !!name && !NON_BRANDS.has(name.trim().toLowerCase());
}

export interface TaxonomyEntry {
  kind: 'category' | 'subcategory';
  id: string;
  slug: string;
  name: string;
  href: string;
}

export interface TaxonomyIndex {
  bySlug: Map<string, TaxonomyEntry>;
  list: TaxonomyEntry[];
}

/** The raw rows the vocabulary is built from (see `SearchVocabularyService.loadSources`). */
export interface VocabularySources {
  rows: Array<{ name: string; keywords: unknown; synonyms: unknown }>;
  taxonomy: [
    Array<{ id: string; name: string; slug: string }>,
    Array<{ id: string; name: string; slug: string; categoryId: string }>,
  ];
  brandRows: Array<{ name: string }>;
  popular: Array<{ query: string; count: number | string }>;
}

/** Admin-entered names carry stray whitespace ("Remote Control (RC) ", " Educational Toys"). */
function tidy(name: string) {
  return name.replace(/\s+/g, ' ').trim();
}

export function buildTaxonomyIndex(
  cats: Array<{ id: string; name: string; slug: string }>,
  subs: Array<{ id: string; name: string; slug: string; categoryId: string }>,
): TaxonomyIndex {
  const list: TaxonomyEntry[] = [];
  const catById = new Map(cats.map((c) => [c.id, c]));
  for (const c of cats) {
    list.push({ kind: 'category', id: c.id, slug: c.slug, name: tidy(c.name), href: `/categories/${c.slug}` });
  }
  for (const s of subs) {
    const parent = catById.get(s.categoryId);
    // A subcategory of an inactive category has no page to link to.
    if (!parent) continue;
    list.push({
      kind: 'subcategory',
      id: s.id,
      slug: s.slug,
      name: tidy(s.name),
      href: `/categories/${parent.slug}/${s.slug}`,
    });
  }
  return { bySlug: new Map(list.map((t) => [t.slug, t])), list };
}

/**
 * Turn logged queries into suggestions worth showing. Until the dropdown
 * stopped calling the logging endpoint, every debounced keystroke was logged
 * as a search, so the history is full of fragments ("dro", "soft t",
 * "demon sla") that "succeeded" only because prefix matching found something.
 * A query is kept only if it is made of real catalogue words and is not just
 * the beginning of a longer popular query.
 */
export function cleanPopularQueries(
  rows: Array<{ query: string; count: number }>,
  isKnown: (q: string) => boolean,
): Array<{ query: string; count: number }> {
  const merged = new Map<string, number>();
  for (const r of rows) {
    // Junk is judged on the raw text: normalising strips the braces that
    // identify the `{search_term_string}` crawler template.
    if (isJunkQuery(r.query)) continue;
    const q = normalizeQuery(r.query).toLowerCase();
    if (isJunkQuery(q) || q.length < 3) continue;
    merged.set(q, (merged.get(q) ?? 0) + r.count);
  }
  const all = [...merged.keys()];
  return [...merged]
    .filter(([q]) => isKnown(q))
    .filter(([q]) => !all.some((other) => other !== q && other.startsWith(q)))
    .map(([query, count]) => ({ query, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * The spelling corrector for a catalogue: which words exist and how common
 * they are, which two-word names get typed run together, and which words
 * stand side by side in product names. Pure, so the tests and the offline
 * eval build exactly the corrector production builds.
 */
export function buildSpellCorrector({ rows, taxonomy, brandRows }: Pick<VocabularySources, 'rows' | 'taxonomy' | 'brandRows'>): SpellCorrector {
  const counts = new Map<string, number>();
  const add = (text: string | null | undefined, weight: number) => {
    if (!text) return;
    for (const t of new Set(tokenize(text))) counts.set(t, (counts.get(t) ?? 0) + weight);
  };
  // Two words side by side in a product name ("teddy bear"), counted once per product.
  const pairCounts = new Map<string, number>();
  for (const r of rows) {
    const nameTokens = tokenize(r.name ?? '');
    const seen = new Set<string>();
    for (let i = 0; i + 1 < nameTokens.length; i++) seen.add(`${nameTokens[i]} ${nameTokens[i + 1]}`);
    for (const pair of seen) pairCounts.set(pair, (pairCounts.get(pair) ?? 0) + 1);
    add(r.name, 3);
    for (const k of toStringList(r.keywords)) add(k, 1);
    for (const s of toStringList(r.synonyms)) add(s, 1);
  }
  const [categoryRows, subcategoryRows] = taxonomy;
  const taxonomyNames = [...categoryRows, ...subcategoryRows].map((t) => t.name);
  for (const name of taxonomyNames) add(name, 5);
  for (const b of brandRows) if (isMeaningfulBrand(b.name)) add(b.name, 5);
  for (const phrase of curatedPhrases()) add(phrase, 2);

  const entries: VocabularyEntry[] = [...counts].map(([word, weight]) => ({ word, weight }));
  // Two-word phrases that people type run together: taxonomy names and
  // curated terms ("soft toy", "hot wheels", "walkie talkie").
  const phrases: VocabularyEntry[] = [
    ...taxonomyNames.map((name) => ({ word: name, weight: 5 })),
    ...curatedPhrases().map((p) => ({ word: p, weight: 3 })),
  ];
  const pairs: VocabularyEntry[] = [...pairCounts].map(([word, weight]) => ({ word, weight }));
  return new SpellCorrector(entries, phrases, pairs);
}

/**
 * In-memory catalogue vocabulary: the spelling corrector and the list of
 * popular successful queries autocomplete completes against.
 *
 * Built from Postgres (the source of truth), not from Meilisearch, so spelling
 * correction keeps working when the engine is down and the Postgres fallback
 * is answering. Refreshed lazily — a request never waits for a rebuild after
 * the first one; it uses the previous vocabulary while the next is built.
 */
@Injectable()
export class SearchVocabularyService {
  private readonly logger = new Logger(SearchVocabularyService.name);
  private corrector: SpellCorrector | null = null;
  private popular: Array<{ query: string; count: number }> = [];
  private taxonomyIndex: TaxonomyIndex = { bySlug: new Map(), list: [] };
  private builtAt = 0;
  private building: Promise<void> | null = null;

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly repo: SearchRepository,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  /** The corrector, building it on first use; null only if the very first build failed. */
  async getCorrector(): Promise<SpellCorrector | null> {
    await this.ensureFresh();
    return this.corrector;
  }

  async popularQueries(): Promise<Array<{ query: string; count: number }>> {
    await this.ensureFresh();
    return this.popular;
  }

  /** Popular queries that start with (or contain a word starting with) the prefix. */
  async completeQuery(prefix: string, limit: number): Promise<string[]> {
    const p = prefix.trim().toLowerCase();
    if (p.length < 2) return [];
    const list = await this.popularQueries();
    const starts = list.filter((q) => q.query.startsWith(p) && q.query !== p);
    const words = list.filter((q) => !q.query.startsWith(p) && q.query.split(' ').some((w) => w.startsWith(p)));
    return [...starts, ...words].slice(0, limit).map((q) => q.query);
  }

  /** Active categories and subcategories by slug, with their storefront links. */
  async taxonomy(): Promise<TaxonomyIndex> {
    await this.ensureFresh();
    return this.taxonomyIndex;
  }

  invalidate() {
    this.builtAt = 0;
  }

  private async ensureFresh() {
    const stale = Date.now() - this.builtAt > REFRESH_MS;
    if (!stale) return;
    if (!this.building) {
      this.building = this.build()
        .catch((err) => {
          // Retry in a minute rather than on every request while the DB is unhappy.
          this.builtAt = Date.now() - REFRESH_MS + 60_000;
          this.logger.warn(`Search vocabulary build failed: ${err instanceof Error ? err.message : err}`);
        })
        .finally(() => {
          this.building = null;
        });
    }
    // First build: wait for it. Later rebuilds: serve the previous vocabulary.
    if (!this.corrector) await this.building;
  }

  /**
   * Everything the vocabulary is built from. Separate from `build()` so the
   * offline golden eval can feed the same builder from a catalogue snapshot
   * instead of Postgres (`scripts/search/golden/snapshot-harness.ts`).
   */
  protected async loadSources(): Promise<VocabularySources> {
    const [rows, taxonomy, brandRows, popular] = await Promise.all([
      this.db
        .select({
          name: products.name,
          keywords: productSearchMeta.keywords,
          synonyms: productSearchMeta.synonyms,
        })
        .from(products)
        .leftJoin(productSearchMeta, eq(productSearchMeta.productId, products.id))
        .where(and(eq(products.isActive, true), isNull(products.deletedAt))),
      Promise.all([
        this.db
          .select({ id: categories.id, name: categories.name, slug: categories.slug })
          .from(categories)
          .where(eq(categories.isActive, true)),
        this.db
          .select({
            id: subcategories.id,
            name: subcategories.name,
            slug: subcategories.slug,
            categoryId: subcategories.categoryId,
          })
          .from(subcategories)
          .where(and(eq(subcategories.isActive, true), isNull(subcategories.deletedAt))),
      ]),
      this.db.select({ name: brands.name }).from(brands).where(eq(brands.isActive, true)),
      this.repo.getTrendingQueries(500, 90, 3).catch(() => []),
    ]);
    return { rows, taxonomy, brandRows, popular };
  }

  private async build() {
    const started = Date.now();
    const { rows, taxonomy, brandRows, popular } = await this.loadSources();

    const [categoryRows, subcategoryRows] = taxonomy;
    const corrector = buildSpellCorrector({ rows, taxonomy, brandRows });
    this.corrector = corrector;
    this.taxonomyIndex = buildTaxonomyIndex(categoryRows, subcategoryRows);
    this.popular = cleanPopularQueries(
      popular.map((p) => ({ query: p.query, count: Number(p.count) })),
      (q) => corrector.isKnownQuery(q),
    );
    this.builtAt = Date.now();
    this.logger.log(
      `Search vocabulary built: ${this.corrector.size} words, ${this.popular.length} popular queries in ${Date.now() - started}ms`,
    );
  }
}
