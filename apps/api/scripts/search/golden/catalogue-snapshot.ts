/**
 * A frozen copy of the PUBLIC catalogue, used to run the golden search eval
 * with no database: the same fields any visitor can read from
 * `GET /v1/products` and `GET /v1/categories/tree`, nothing else.
 *
 * What a snapshot cannot hold (not public): search keywords, hidden keywords,
 * descriptions, variant SKUs, discovery-dimension membership, popularity
 * scores, and admin-managed synonyms. Recall measured on a snapshot is
 * therefore a LOWER bound on production. Use it to compare one code version
 * against another, not as the true production number.
 *
 * Two more differences from production, which affect ORDER rather than recall:
 *   - every product has popularity 0 (and the public listing reports all of
 *     them in stock), so ranking ties fall back to index order. Top-5 order
 *     on a snapshot is not the order a shopper sees.
 *   - only the products index exists. Brand, collection and blog lookups on
 *     the results page find nothing; they are not scored.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProductSearchDocument } from '../../../src/modules/search/indexing/product-document.builder';
import type { VocabularySources } from '../../../src/modules/search/engines/search-vocabulary.service';

export const SNAPSHOT_FILE = resolve(__dirname, '../../../test/search/catalogue-snapshot.json.gz');
export const SNAPSHOT_META_FILE = resolve(__dirname, '../../../test/search/catalogue-snapshot.meta.json');

export interface SnapshotProduct {
  id: string;
  slug: string;
  name: string;
  brandId: string | null;
  brandName: string | null;
  brandSlug: string | null;
  categoryId: string;
  categoryName: string | null;
  categorySlug: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  subcategorySlug: string | null;
  sellingPrice: number;
  mrp: number | null;
  inStock: boolean;
  featured: boolean;
  averageRating: number;
  reviewCount: number;
  ageMin: number | null;
  ageMax: number | null;
  mpn: string | null;
  updatedAt: string | null;
}

export interface SnapshotCategory {
  id: string;
  name: string;
  slug: string;
}

export interface SnapshotSubcategory extends SnapshotCategory {
  categoryId: string;
}

export interface CatalogueSnapshot {
  version: 1;
  takenAt: string;
  source: string;
  categories: SnapshotCategory[];
  subcategories: SnapshotSubcategory[];
  products: SnapshotProduct[];
}

export interface SnapshotMeta {
  takenAt: string;
  source: string;
  products: number;
  categories: number;
  subcategories: number;
  productsWithSubcategory: number;
  sha256: string;
  notPublic: string[];
}

const NOT_PUBLIC = [
  'search keywords and hidden keywords',
  'descriptions',
  'variant SKUs and barcodes',
  'discovery dimensions (age, occasion, interest)',
  'popularity and trending scores',
  'admin-managed synonyms and ranking rules',
];

const byIdOrder = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));

/**
 * Hash of the catalogue itself: products and taxonomy in a fixed order, and
 * NOT the time it was fetched. Fetching an unchanged catalogue again gives
 * the same hash, so a baseline stays comparable.
 */
export function catalogueHash(snapshot: CatalogueSnapshot): string {
  const content = {
    categories: byIdOrder(snapshot.categories),
    subcategories: byIdOrder(snapshot.subcategories),
    products: byIdOrder(snapshot.products),
  };
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

export function snapshotMeta(snapshot: CatalogueSnapshot): SnapshotMeta {
  return {
    takenAt: snapshot.takenAt,
    source: snapshot.source,
    products: snapshot.products.length,
    categories: snapshot.categories.length,
    subcategories: snapshot.subcategories.length,
    productsWithSubcategory: snapshot.products.filter((p) => p.subcategorySlug).length,
    sha256: catalogueHash(snapshot),
    notPublic: NOT_PUBLIC,
  };
}

export function saveSnapshot(snapshot: CatalogueSnapshot): SnapshotMeta {
  const ordered: CatalogueSnapshot = { ...snapshot, products: byIdOrder(snapshot.products) };
  writeFileSync(SNAPSHOT_FILE, gzipSync(Buffer.from(JSON.stringify(ordered), 'utf8'), { level: 9 }));
  const meta = snapshotMeta(ordered);
  writeFileSync(SNAPSHOT_META_FILE, `${JSON.stringify(meta, null, 2)}\n`);
  return meta;
}

export function loadSnapshot(file = SNAPSHOT_FILE): CatalogueSnapshot {
  const json = gunzipSync(readFileSync(file)).toString('utf8');
  const snapshot = JSON.parse(json) as CatalogueSnapshot;
  if (snapshot.version !== 1 || !Array.isArray(snapshot.products)) {
    throw new Error(`Unreadable catalogue snapshot: ${file}`);
  }
  return snapshot;
}

export function snapshotSha256(file = SNAPSHOT_FILE): string {
  return catalogueHash(loadSnapshot(file));
}

/** Active brands that appear on at least one product. */
export function snapshotBrands(snapshot: CatalogueSnapshot) {
  return [
    ...new Map(
      snapshot.products
        .filter((p) => p.brandId && p.brandName && p.brandSlug)
        .map((p) => [p.brandId!, { id: p.brandId!, name: p.brandName!, slug: p.brandSlug!, isActive: true, description: null, logoUrl: null }]),
    ).values(),
  ];
}

/** What `SearchVocabularyService.loadSources()` would read from Postgres, from the snapshot. */
export function snapshotVocabularySources(snapshot: CatalogueSnapshot): VocabularySources {
  return {
    rows: snapshot.products.map((p) => ({ name: p.name, keywords: null, synonyms: null })),
    taxonomy: [snapshot.categories, snapshot.subcategories],
    brandRows: snapshotBrands(snapshot).map((b) => ({ name: b.name })),
    popular: [],
  };
}

/** The search document the real builder would produce, from public fields only. */
export function snapshotToDocument(p: SnapshotProduct): ProductSearchDocument {
  const published = p.updatedAt ? Date.parse(p.updatedAt) : NaN;
  return {
    id: p.id,
    name: p.name.replace(/\s+/g, ' ').trim(),
    slug: p.slug,
    categoryName: p.categoryName,
    subcategoryName: p.subcategoryName,
    brandName: p.brandName,
    keywords: [],
    synonyms: [],
    hiddenKeywords: [],
    shortDescription: null,
    description: null,
    skus: p.mpn ? [p.mpn] : [],
    basePrice: p.sellingPrice,
    compareAtPrice: p.mrp,
    hasDiscount: p.mrp != null && p.mrp > p.sellingPrice,
    isActive: true,
    isFeatured: p.featured,
    inStock: p.inStock,
    stockRank: p.inStock ? 1 : 0,
    categoryId: p.categoryId,
    categorySlug: p.categorySlug,
    subcategoryId: p.subcategoryId,
    subcategorySlug: p.subcategorySlug,
    brandId: p.brandId,
    brandSlug: p.brandSlug,
    ageMin: p.ageMin,
    ageMax: p.ageMax,
    dimensionSlugs: [],
    averageRating: p.averageRating,
    reviewCount: p.reviewCount,
    popularityScore: 0,
    trendingScore: 0,
    publishedAt: Number.isFinite(published) ? published : null,
    boost: 0,
    imageUrl: null,
  };
}
