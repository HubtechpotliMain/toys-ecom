/**
 * Age discovery end to end against a real Postgres: operator curation in the
 * wizard (discovery_dimension_products) must be what the storefront age
 * filter returns, and saving memberships must keep products.age_min/age_max
 * in sync.
 *
 * Requires DATABASE_URL (CI's api-integration job). Skips when unset. Never
 * point this at production: it inserts and deletes fixture rows.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDatabase,
  categories,
  discoveryDimensionProducts,
  discoveryDimensions,
  products,
} from '@repo/database';
import { eq, inArray } from 'drizzle-orm';
import { CatalogRepository } from '../src/modules/catalog/catalog.repository';
import { DiscoveryRepository } from '../src/modules/discovery/discovery.repository';

const DATABASE_URL = process.env.DATABASE_URL;
const describeIfDb = DATABASE_URL ? describe : describe.skip;

describeIfDb('Age discovery — memberships drive the storefront filter (real DB)', () => {
  let created: ReturnType<typeof createDatabase>;
  let catalog: CatalogRepository;
  let discovery: DiscoveryRepository;
  let categoryId: string;
  let dim35: string;
  let dim58: string;

  const P = {
    curated35: 'aaaaaaaa-0000-4000-8000-000000000001', // ticked "3–5", no numeric age
    noAge: 'aaaaaaaa-0000-4000-8000-000000000002', // nothing at all
    numeric58: 'aaaaaaaa-0000-4000-8000-000000000003', // imported ages 72–96 months, no membership
    curated58numeric35: 'aaaaaaaa-0000-4000-8000-000000000004', // ticked "5–8" but numeric says 36–60: membership wins
  };

  beforeAll(async () => {
    created = createDatabase(DATABASE_URL!);
    catalog = new CatalogRepository(created, {} as never);
    discovery = new DiscoveryRepository(created);
    const db = created.db;

    const [cat] = await db.insert(categories).values({ name: 'Age Fixture Category', slug: 'age-fixture-category-e2e', isActive: true }).returning();
    categoryId = cat!.id;

    const dims = await db
      .insert(discoveryDimensions)
      .values([
        { type: 'age', slug: 'test-3-5-years', name: 'Test 3–5', sortOrder: 901, isActive: true, metadata: { ageMin: 36, ageMax: 60 } },
        { type: 'age', slug: 'test-5-8-years', name: 'Test 5–8', sortOrder: 902, isActive: true, metadata: { ageMin: 60, ageMax: 96 } },
      ] as never)
      .returning({ id: discoveryDimensions.id, slug: discoveryDimensions.slug });
    dim35 = dims.find((d) => d.slug === 'test-3-5-years')!.id;
    dim58 = dims.find((d) => d.slug === 'test-5-8-years')!.id;

    const rows = [
      { id: P.curated35, slug: 'age-fx-curated-35', ageMin: null, ageMax: null },
      { id: P.noAge, slug: 'age-fx-no-age', ageMin: null, ageMax: null },
      { id: P.numeric58, slug: 'age-fx-numeric-58', ageMin: 72, ageMax: 96 },
      { id: P.curated58numeric35, slug: 'age-fx-curated-58-numeric-35', ageMin: 36, ageMax: 60 },
    ];
    for (const r of rows) {
      await db.insert(products).values({
        id: r.id,
        categoryId,
        name: `Fixture ${r.slug}`,
        slug: r.slug,
        basePrice: '499.00',
        isActive: true,
        ageMin: r.ageMin,
        ageMax: r.ageMax,
      });
    }
    await db.insert(discoveryDimensionProducts).values([
      { dimensionId: dim35, productId: P.curated35, sortOrder: 0 },
      { dimensionId: dim58, productId: P.curated58numeric35, sortOrder: 0 },
    ]);
  });

  afterAll(async () => {
    const db = created.db;
    await db.delete(discoveryDimensionProducts).where(inArray(discoveryDimensionProducts.productId, Object.values(P)));
    await db.delete(products).where(inArray(products.id, Object.values(P)));
    await db.delete(discoveryDimensions).where(inArray(discoveryDimensions.id, [dim35, dim58]));
    await db.delete(categories).where(eq(categories.id, categoryId));
    await created.client.end({ timeout: 5 });
  });

  const list = (ageSlug: string, ageMinMonths: number, ageMaxMonths: number) =>
    catalog.listProducts({ categoryId, limit: 50, offset: 0, ageSlug, ageMinMonths, ageMaxMonths }).then((rows) => rows.map((r) => r.id));

  it('3–5 Years: the curated product appears; no-age, other-band numeric and other-band curated products do not', async () => {
    const ids = await list('test-3-5-years', 36, 60);
    expect(ids).toContain(P.curated35);
    expect(ids).not.toContain(P.noAge);
    expect(ids).not.toContain(P.numeric58);
    // Curated into 5–8: the operator's choice beats a stale numeric range.
    expect(ids).not.toContain(P.curated58numeric35);
  });

  it('5–8 Years: numeric-only products fall back to the range; curated products follow their band', async () => {
    const ids = await list('test-5-8-years', 60, 96);
    expect(ids).toContain(P.numeric58);
    expect(ids).toContain(P.curated58numeric35);
    expect(ids).not.toContain(P.curated35);
    expect(ids).not.toContain(P.noAge);
  });

  it('count and list agree', async () => {
    const [{ count }] = await catalog.countProducts({ categoryId, ageSlug: 'test-3-5-years', ageMinMonths: 36, ageMaxMonths: 60 });
    expect(Number(count)).toBe((await list('test-3-5-years', 36, 60)).length);
  });

  it('saving memberships derives products.age_min/age_max and removing them clears the range', async () => {
    const result = await discovery.setProductMembershipsAtomic(P.noAge, [dim35, dim58]);
    expect(result).toMatchObject({ added: 2, removed: 0, age: { ageMin: 36, ageMax: 96 } });
    const [row] = await created.db.select({ ageMin: products.ageMin, ageMax: products.ageMax }).from(products).where(eq(products.id, P.noAge));
    expect(row).toEqual({ ageMin: 36, ageMax: 96 });

    // Now curated: appears in both bands, and only in those.
    expect(await list('test-3-5-years', 36, 60)).toContain(P.noAge);
    expect(await list('test-5-8-years', 60, 96)).toContain(P.noAge);

    const cleared = await discovery.setProductMembershipsAtomic(P.noAge, []);
    expect(cleared).toMatchObject({ added: 0, removed: 2, age: { ageMin: null, ageMax: null } });
    expect(await list('test-3-5-years', 36, 60)).not.toContain(P.noAge);
  });

  it('a save that touches no age dimension leaves the product age untouched', async () => {
    const before = await created.db.select({ ageMin: products.ageMin }).from(products).where(eq(products.id, P.numeric58));
    const result = await discovery.setProductMembershipsAtomic(P.numeric58, []);
    expect(result.age).toBeNull();
    const after = await created.db.select({ ageMin: products.ageMin }).from(products).where(eq(products.id, P.numeric58));
    expect(after).toEqual(before);
  });
});
