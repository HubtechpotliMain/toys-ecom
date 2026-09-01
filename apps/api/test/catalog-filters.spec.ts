/**
 * Real execution test for the product filtering fix (age, price, discount,
 * inStock — individually and combined). Runs against an actual Postgres
 * database (CI's `api-integration` job service container), not mocked —
 * "the code could compile while the SQL logic is wrong" was the exact
 * concern this addresses. Instantiates CatalogRepository directly against a
 * real DB connection rather than bootstrapping the full Nest app, since
 * listProducts()/countProducts() don't touch MediaResolverService.
 *
 * Requires DATABASE_URL (set by ci.yml's api-integration job). Skips
 * entirely if unset, so `pnpm test` still passes locally without a DB.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, categories, products, productVariants, inventory } from '@repo/database';
import { CatalogRepository } from '../src/modules/catalog/catalog.repository';

const DATABASE_URL = process.env.DATABASE_URL;
const describeIfDb = DATABASE_URL ? describe : describe.skip;

describeIfDb('CatalogRepository — filter correctness (real DB)', () => {
  let db: ReturnType<typeof createDatabase>['db'];
  let client: ReturnType<typeof createDatabase>['client'];
  let repo: CatalogRepository;
  let categoryId: string;

  // Products span the exact combinations requested for verification:
  // age 3-5y (36-60mo), price ₹500-1000, discount bucket '30' (20-30%), inStock.
  const PRODUCT_IDS: Record<string, string> = {
    // Matches ALL four filters when combined.
    allMatch: '11111111-1111-1111-1111-111111111111',
    // Wrong age (1-2y) — should be excluded by the age filter.
    wrongAge: '22222222-2222-2222-2222-222222222222',
    // Right age, price out of ₹500-1000 range.
    wrongPrice: '33333333-3333-3333-3333-333333333333',
    // Right age + price, no discount (0%) — should miss the '30' bucket.
    wrongDiscount: '44444444-4444-4444-4444-444444444444',
    // Right age + price + discount, but out of stock.
    outOfStock: '55555555-5555-5555-5555-555555555555',
  };

  beforeAll(async () => {
    const created = createDatabase(DATABASE_URL!);
    db = created.db;
    client = created.client;
    // listProducts()/countProducts() never touch MediaResolverService — the
    // second constructor arg is only exercised by other repository methods.
    repo = new CatalogRepository(created, {} as never);

    const [cat] = await db
      .insert(categories)
      .values({ name: 'Test Filter Category', slug: 'test-filter-category-e2e', isActive: true })
      .returning();
    categoryId = cat!.id;

    const fixtures = [
      { id: PRODUCT_IDS.allMatch, slug: 'test-filter-all-match', ageMin: 36, ageMax: 60, basePrice: '700.00', compareAtPrice: '900.00', inStock: true },
      { id: PRODUCT_IDS.wrongAge, slug: 'test-filter-wrong-age', ageMin: 12, ageMax: 24, basePrice: '700.00', compareAtPrice: '900.00', inStock: true },
      { id: PRODUCT_IDS.wrongPrice, slug: 'test-filter-wrong-price', ageMin: 36, ageMax: 60, basePrice: '1500.00', compareAtPrice: '2000.00', inStock: true },
      { id: PRODUCT_IDS.wrongDiscount, slug: 'test-filter-wrong-discount', ageMin: 36, ageMax: 60, basePrice: '700.00', compareAtPrice: null, inStock: true },
      { id: PRODUCT_IDS.outOfStock, slug: 'test-filter-out-of-stock', ageMin: 36, ageMax: 60, basePrice: '700.00', compareAtPrice: '900.00', inStock: false },
    ];

    for (const f of fixtures) {
      await db.insert(products).values({
        id: f.id,
        categoryId,
        name: `Fixture ${f.slug}`,
        slug: f.slug,
        basePrice: f.basePrice,
        compareAtPrice: f.compareAtPrice,
        isActive: true,
        ageMin: f.ageMin,
        ageMax: f.ageMax,
      });
      const [variant] = await db
        .insert(productVariants)
        .values({
          productId: f.id,
          sku: `SKU-${f.slug}`,
          price: f.basePrice,
          isDefault: true,
          isActive: true,
        })
        .returning();
      await db.insert(inventory).values({
        variantId: variant!.id,
        quantity: f.inStock ? 10 : 0,
        reservedQuantity: 0,
      });
    }
  });

  afterAll(async () => {
    // Explicit cleanup by ID — cascades (onDelete: 'cascade') handle variants/inventory.
    for (const id of Object.values(PRODUCT_IDS)) {
      await client`DELETE FROM products WHERE id = ${id}`;
    }
    await client`DELETE FROM categories WHERE id = ${categoryId}`;
    await client.end({ timeout: 5 });
  });

  it('age filter (3-5 years / 36-60mo) returns only matching products', async () => {
    const rows = await repo.listProducts({
      categoryId,
      limit: 50,
      offset: 0,
      ageMinMonths: 36,
      ageMaxMonths: 60,
    });
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(PRODUCT_IDS.allMatch);
    expect(ids).not.toContain(PRODUCT_IDS.wrongAge);
  });

  it('price filter (₹500-1000) returns only products in range', async () => {
    const rows = await repo.listProducts({
      categoryId,
      limit: 50,
      offset: 0,
      minPrice: 500,
      maxPrice: 1000,
    });
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(PRODUCT_IDS.allMatch);
    expect(ids).not.toContain(PRODUCT_IDS.wrongPrice);
  });

  it("discount bucket '30' (20-30% off) returns only products in that exact range", async () => {
    const rows = await repo.listProducts({
      categoryId,
      limit: 50,
      offset: 0,
      discountBucket: '30',
    });
    const ids = rows.map((r) => r.id);
    // allMatch: (900-700)/900 = 22.2% -> inside (20, 30]
    expect(ids).toContain(PRODUCT_IDS.allMatch);
    // wrongDiscount has no compareAtPrice -> 0% discount, must be excluded
    expect(ids).not.toContain(PRODUCT_IDS.wrongDiscount);
  });

  it('inStock filter excludes products with zero available inventory', async () => {
    const rows = await repo.listProducts({
      categoryId,
      limit: 50,
      offset: 0,
      inStockOnly: true,
    });
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(PRODUCT_IDS.allMatch);
    expect(ids).not.toContain(PRODUCT_IDS.outOfStock);
  });

  it('combined filters (age 3-5 + price 500-1000 + discount 20-30% + inStock) return exactly the one matching product', async () => {
    const rows = await repo.listProducts({
      categoryId,
      limit: 50,
      offset: 0,
      ageMinMonths: 36,
      ageMaxMonths: 60,
      minPrice: 500,
      maxPrice: 1000,
      discountBucket: '30',
      inStockOnly: true,
    });
    const ids = rows.map((r) => r.id);
    expect(ids).toEqual([PRODUCT_IDS.allMatch]);

    const countResult = await repo.countProducts({
      categoryId,
      ageMinMonths: 36,
      ageMaxMonths: 60,
      minPrice: 500,
      maxPrice: 1000,
      discountBucket: '30',
      inStockOnly: true,
    });
    expect(Number(countResult[0]?.count ?? -1)).toBe(1);
  });

  it('category-scoped query (same method the category page uses) applies filters identically', async () => {
    // apps/api catalog.service.ts getCategory() calls this exact repository
    // method with categoryId set — verifying it here covers both /products
    // and /categories/[slug] with one assertion, since they share this code path.
    //
    // The full filter set has to be passed for the result to be comparable to
    // the combined-filter test above. This previously sent only inStockOnly +
    // discountBucket while still asserting the four-filter answer, so it failed
    // against a real database: `wrongAge` (22.2% off, in stock) and
    // `wrongPrice` (25% off, in stock) both legitimately satisfy those two
    // filters, and only the age and price predicates exclude them.
    const rows = await repo.listProducts({
      categoryId,
      limit: 50,
      offset: 0,
      ageMinMonths: 36,
      ageMaxMonths: 60,
      minPrice: 500,
      maxPrice: 1000,
      discountBucket: '30',
      inStockOnly: true,
    });
    expect(rows.map((r) => r.id)).toEqual([PRODUCT_IDS.allMatch]);
  });

  it('applies each filter independently rather than only in combination', async () => {
    // Guards the opposite mistake to the one above: a predicate that silently
    // does nothing would still pass the combined test if the other three
    // filters happened to narrow the set on their own. With only stock and
    // discount applied, everything in stock and discounted must come back.
    const rows = await repo.listProducts({
      categoryId,
      limit: 50,
      offset: 0,
      inStockOnly: true,
      discountBucket: '30',
    });
    expect(rows.map((r) => r.id).sort()).toEqual(
      [PRODUCT_IDS.allMatch, PRODUCT_IDS.wrongAge, PRODUCT_IDS.wrongPrice].sort(),
    );
  });
});
