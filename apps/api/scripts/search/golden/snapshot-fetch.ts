/**
 * Refresh the catalogue snapshot the golden search eval runs on.
 *
 *   pnpm --filter @toy-ecom/api search:eval:snapshot
 *
 * Reads ONLY public, cached listing endpoints (`/categories/tree`,
 * `/products`, `/categories/:slug`), one request at a time. It never calls `/search` (which
 * writes production analytics), never reads a product page and never
 * touches a database. About 70 small requests in total.
 *
 * Refreshing the snapshot changes what every golden query is scored
 * against, so re-save the baseline in the same commit.
 */
import { setDefaultResultOrder } from 'node:dns';
import {
  saveSnapshot,
  type CatalogueSnapshot,
  type SnapshotCategory,
  type SnapshotProduct,
  type SnapshotSubcategory,
} from './catalogue-snapshot';

// This laptop's IPv6 route stalls for 20 s before falling back.
setDefaultResultOrder('ipv4first');

const API = (process.env.SNAPSHOT_API_URL ?? 'https://api.khilonajunction.com/v1').replace(/\/$/, '');
const PAGE_SIZE = 100; // the API rejects anything larger
const PAUSE_MS = 250;

interface ApiProduct {
  id: string;
  slug: string;
  name: string;
  brand: { id: string; name: string; slug: string } | null;
  category: { id: string; name: string; slug: string } | null;
  pricing: { sellingPrice: string; mrp: string | null } | null;
  inStock: boolean;
  flags: { featured?: boolean } | null;
  averageRating: string | number | null;
  reviewCount: number | null;
  ageMin: number | null;
  ageMax: number | null;
  mpn: string | null;
  updatedAt: string | null;
}

interface ApiCategory extends SnapshotCategory {
  isActive?: boolean;
  deletedAt?: string | null;
  subcategories?: Array<SnapshotCategory & { isActive?: boolean; deletedAt?: string | null }>;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
const num = (v: string | number | null | undefined) => {
  const n = typeof v === 'number' ? v : v == null ? NaN : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

async function getJson<T>(path: string): Promise<{ data: T; meta?: { total?: number } }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}${path}`, {
        headers: { accept: 'application/json', 'user-agent': 'kj-search-eval/1.0' },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as { data: T; meta?: { total?: number } };
    } catch (err) {
      if (attempt >= 3) throw new Error(`GET ${path} failed: ${err instanceof Error ? err.message : String(err)}`);
      await sleep(2_000 * attempt);
    }
  }
}

/**
 * Reads every page of one listing. Stops only when the server's own total is
 * reached: a missing total or an early short page is an error, never a
 * silently smaller catalogue.
 */
async function readAllPages(
  what: string,
  fetchPage: (page: number) => Promise<{ items: ApiProduct[] | undefined; total: number | undefined }>,
): Promise<ApiProduct[]> {
  const out: ApiProduct[] = [];
  for (let page = 1; page <= 200; page++) {
    const { items, total } = await fetchPage(page);
    if (!Array.isArray(items)) throw new Error(`${what}: page ${page} has no product list`);
    if (typeof total !== 'number' || !Number.isFinite(total)) throw new Error(`${what}: page ${page} has no total`);
    out.push(...items);
    await sleep(PAUSE_MS);
    if (out.length === total) return out;
    if (out.length > total || items.length === 0) {
      throw new Error(`${what}: read ${out.length} products but the server reports ${total}`);
    }
  }
  throw new Error(`${what}: more than 200 pages`);
}

function listAll(): Promise<ApiProduct[]> {
  return readAllPages('all products', async (page) => {
    const res = await getJson<ApiProduct[]>(`/products?limit=${PAGE_SIZE}&page=${page}`);
    return { items: res.data, total: res.meta?.total };
  });
}

/**
 * Members of one subcategory. `/products` ignores its `subcategory`
 * parameter (measured 26 Nov 2026: it answers with the whole category), so
 * this reads the category endpoint, which does filter.
 */
function listSubcategory(category: string, subcategory: string): Promise<ApiProduct[]> {
  type CategoryPage = { products?: ApiProduct[]; meta?: { total?: number } };
  return readAllPages(`${category}/${subcategory}`, async (page) => {
    const res = await getJson<CategoryPage>(
      `/categories/${encodeURIComponent(category)}?subcategory=${encodeURIComponent(subcategory)}&limit=${PAGE_SIZE}&page=${page}`,
    );
    return { items: res.data?.products, total: res.data?.meta?.total };
  });
}

async function main() {
  const tree = (await getJson<ApiCategory[]>('/categories/tree')).data.filter((c) => c.isActive !== false && !c.deletedAt);
  const categories: SnapshotCategory[] = tree.map((c) => ({ id: c.id, name: tidy(c.name), slug: c.slug }));
  const subcategories: SnapshotSubcategory[] = tree.flatMap((c) =>
    (c.subcategories ?? [])
      .filter((s) => s.isActive !== false && !s.deletedAt)
      .map((s) => ({ id: s.id, name: tidy(s.name), slug: s.slug, categoryId: c.id })),
  );

  const all = await listAll();
  process.stdout.write(`products: ${all.length}\n`);

  // The listing does not say which subcategory a product is in, so ask for
  // each subcategory's members.
  const subOf = new Map<string, SnapshotSubcategory>();
  const categorySlug = new Map(categories.map((c) => [c.id, c.slug]));
  for (const sub of subcategories) {
    const parent = categorySlug.get(sub.categoryId)!;
    const members = await listSubcategory(parent, sub.slug);
    const inParent = all.filter((p) => p.category?.slug === parent).length;
    // If the filter were ignored we would get the whole category back.
    if (members.length === inParent && inParent > 0 && subcategories.filter((s) => s.categoryId === sub.categoryId).length > 1) {
      process.stdout.write(`  warning: ${parent}/${sub.slug} returned the whole category (${inParent}); skipped\n`);
      continue;
    }
    for (const m of members) if (!subOf.has(m.id)) subOf.set(m.id, sub);
    process.stdout.write(`  ${parent}/${sub.slug}: ${members.length}\n`);
  }

  const products: SnapshotProduct[] = all.map((p) => {
    const sub = subOf.get(p.id) ?? null;
    return {
      id: p.id,
      slug: p.slug,
      name: tidy(p.name),
      brandId: p.brand?.id ?? null,
      brandName: p.brand ? tidy(p.brand.name) : null,
      brandSlug: p.brand?.slug ?? null,
      categoryId: p.category?.id ?? '',
      categoryName: p.category ? tidy(p.category.name) : null,
      categorySlug: p.category?.slug ?? null,
      subcategoryId: sub?.id ?? null,
      subcategoryName: sub?.name ?? null,
      subcategorySlug: sub?.slug ?? null,
      sellingPrice: num(p.pricing?.sellingPrice),
      mrp: p.pricing?.mrp == null ? null : num(p.pricing.mrp),
      inStock: p.inStock === true,
      featured: p.flags?.featured === true,
      averageRating: num(p.averageRating),
      reviewCount: p.reviewCount ?? 0,
      ageMin: p.ageMin ?? null,
      ageMax: p.ageMax ?? null,
      mpn: p.mpn?.trim() || null,
      updatedAt: p.updatedAt ?? null,
    };
  });

  const ids = new Set(products.map((p) => p.id));
  if (ids.size !== products.length) throw new Error('Duplicate product ids in the listing; snapshot not saved');
  if (products.length < 100) throw new Error(`Only ${products.length} products returned; snapshot not saved`);

  const snapshot: CatalogueSnapshot = {
    version: 1,
    takenAt: new Date().toISOString(),
    source: API,
    categories,
    subcategories,
    products,
  };
  const meta = saveSnapshot(snapshot);
  process.stdout.write(`${JSON.stringify(meta, null, 1)}\n`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
