import { describe, expect, it, beforeEach } from 'vitest';
import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';
import { PlmService } from '../src/modules/plm/plm.service';
import {
  sanitizeWizardProductData,
  translateProductWriteError,
} from '../src/modules/plm/product-write.utils';

/**
 * Regression tests for the "Could not create draft product: Failed query:
 * insert into products …" incident.
 *
 * Root cause: the wizard sent `basePrice: -5` (a negative selling price);
 * `sanitizeWizardProductData` accepted it, Postgres rejected the row on
 * `chk_products_base_price`, and `asBadRequest` wrapped drizzle's message —
 * the full INSERT with every bound parameter — into a BadRequestException the
 * global filter then forwarded verbatim. The same wrapper leaked slug and
 * foreign-key failures the same way, which is why the error looked random.
 */

/** Builds the exact shape drizzle-orm >= 0.44 throws: wrapper with the driver error in `.cause`. */
function drizzleError(pg: { code: string; constraint_name?: string; column_name?: string }) {
  const cause = Object.assign(new Error('driver message'), pg);
  return Object.assign(new Error('Failed query: insert into "products" (…) values ($1, $2)\nparams: 81b6…,,-5.00'), { cause });
}

const body = (e: unknown) => (e as HttpException).getResponse() as Record<string, unknown>;

describe('sanitizeWizardProductData', () => {
  it('turns empty optional uuids into NULL instead of "" (the 22P02 case)', () => {
    const out = sanitizeWizardProductData({
      name: 'Wooden Alphabet Puzzle – ABC Letter Puzzle Game for Kids',
      categoryId: '81b68641-f283-47b9-a27e-43e903908b0f',
      subcategoryId: '',
      brandId: '',
      basePrice: 149,
    });
    expect(out.subcategoryId).toBeNull();
    expect(out.brandId).toBeNull();
    expect(out.basePrice).toBe('149.00');
  });

  it('rejects a negative selling price with a field error rather than reaching the CHECK constraint', () => {
    let err: unknown;
    try {
      sanitizeWizardProductData({ name: 'x', categoryId: '81b68641-f283-47b9-a27e-43e903908b0f', basePrice: -5 });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(BadRequestException);
    const b = body(err);
    expect(b.error).toBe('PRODUCT_VALIDATION_FAILED');
    expect((b.fieldErrors as Record<string, string>).basePrice).toMatch(/cannot be negative/);
    expect(JSON.stringify(b)).not.toMatch(/Failed query|insert into/);
  });

  it('rejects a malformed uuid with a readable message naming the field', () => {
    let err: unknown;
    try {
      sanitizeWizardProductData({ name: 'x', categoryId: 'not-a-uuid', basePrice: 10 });
    } catch (e) {
      err = e;
    }
    const b = body(err);
    expect((b.fieldErrors as Record<string, string>).categoryId).toMatch(/Category is not a valid selection/);
  });

  it('rejects GST above 100 and MRP below selling price', () => {
    expect(() => sanitizeWizardProductData({ name: 'x', basePrice: 10, gstRate: 180 })).toThrow(BadRequestException);
    let err: unknown;
    try {
      sanitizeWizardProductData({ name: 'x', basePrice: 999, compareAtPrice: 500 });
    } catch (e) {
      err = e;
    }
    expect((body(err).fieldErrors as Record<string, string>).compareAtPrice).toMatch(/MRP cannot be lower/);
  });
});

describe('translateProductWriteError', () => {
  it('maps uq_products_slug to a 409 that names the slug and never echoes SQL', () => {
    let err: unknown;
    try {
      translateProductWriteError(drizzleError({ code: '23505', constraint_name: 'uq_products_slug' }), 'Could not create draft product');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ConflictException);
    expect(String(body(err).message)).toMatch(/slug is already in use/);
    expect(JSON.stringify(body(err))).not.toMatch(/Failed query|params:/);
  });

  it('maps chk_products_base_price to "Selling price cannot be negative"', () => {
    let err: unknown;
    try {
      translateProductWriteError(drizzleError({ code: '23514', constraint_name: 'chk_products_base_price' }), 'x');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(BadRequestException);
    expect((body(err).fieldErrors as Record<string, string>).basePrice).toBe('Selling price cannot be negative.');
  });

  it('maps a brand foreign-key failure to a re-select message', () => {
    let err: unknown;
    try {
      translateProductWriteError(drizzleError({ code: '23503', constraint_name: 'products_brand_id_brands_id_fk' }), 'x');
    } catch (e) {
      err = e;
    }
    expect((body(err).fieldErrors as Record<string, string>).brandId).toMatch(/selected brand no longer exists/);
  });

  it('maps an empty-string uuid (22P02) to a readable validation message', () => {
    let err: unknown;
    try {
      translateProductWriteError(drizzleError({ code: '22P02' }), 'Could not create draft product');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(BadRequestException);
    expect(String(body(err).message)).toMatch(/invalid value/);
    expect(String(body(err).message)).not.toMatch(/Failed query/);
  });

  it('rethrows unknown failures untouched so the global filter masks them (no SQL in any HttpException)', () => {
    const raw = drizzleError({ code: '42703' });
    expect(() => translateProductWriteError(raw, 'x')).toThrow(raw);
  });

  it('passes already-shaped HTTP exceptions through', () => {
    const e = new ConflictException('kept');
    expect(() => translateProductWriteError(e, 'x')).toThrow(e);
  });
});

// ─── createDraftProduct over a fake repository ───────────────────────────────

const ADMIN = 'c746ddd3-a2e8-4d9d-8e7f-bf639583b942';
const OTHER_ADMIN = 'c4257b79-7c6b-42aa-85fe-bf982d124743';
const CATEGORY = '81b68641-f283-47b9-a27e-43e903908b0f';
const SUBCATEGORY = '7d1e7d63-588a-4c88-b076-a149762f59e3';

interface Row {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdBy: string | null;
  createdAt: Date;
  categoryId: string;
  basePrice: string;
}

class FakeWorld {
  products: Row[] = [];
  drafts: Array<{ productId: string; step: string; data: Record<string, unknown> }> = [];
  subcategories = new Map<string, string>([[SUBCATEGORY, CATEGORY]]);
  atomicCalls = 0;
  notified: string[] = [];
  /** Simulates a second request winning the slug race between the pre-check and the INSERT. */
  raceOnce: (() => void) | null = null;

  repo = {
    findSubcategoryCategory: async (id: string) => {
      const categoryId = this.subcategories.get(id);
      return categoryId ? { id, categoryId } : null;
    },
    findLiveProductBySlug: async (slug: string) => this.products.find((p) => p.slug.toLowerCase() === slug.toLowerCase()) ?? null,
    createDraftProductAtomic: async (values: Record<string, unknown>, opts: { draftData: Record<string, unknown>; adminUserId?: string }) => {
      this.atomicCalls += 1;
      if (this.raceOnce) {
        const run = this.raceOnce;
        this.raceOnce = null;
        run();
      }
      // uq_products_slug (partial, deleted_at IS NULL)
      if (this.products.some((p) => p.slug === values.slug)) {
        throw drizzleError({ code: '23505', constraint_name: 'uq_products_slug' });
      }
      if (Number(values.basePrice) < 0) {
        throw drizzleError({ code: '23514', constraint_name: 'chk_products_base_price' });
      }
      const row: Row = {
        id: `p-${this.products.length + 1}`,
        name: String(values.name),
        slug: String(values.slug),
        status: String(values.status),
        createdBy: (values.createdBy as string | null) ?? null,
        createdAt: new Date(),
        categoryId: String(values.categoryId),
        basePrice: String(values.basePrice),
      };
      this.products.push(row);
      this.drafts.push({ productId: row.id, step: 'basic', data: opts.draftData });
      return { product: row, skeleton: { variantId: 'v1', sku: 'SKU' } };
    },
    upsertDraft: async (productId: string, step: string, data: Record<string, unknown>) => {
      const existing = this.drafts.find((d) => d.productId === productId && d.step === step);
      if (existing) existing.data = data;
      else this.drafts.push({ productId, step, data });
      return [{ productId, step, data }];
    },
    ensureDefaultVariantAndInventory: async () => ({ variantId: 'v1', sku: 'SKU' }),
    updateDefaultVariantPricing: async () => undefined,
  };

  catalog = {
    requireProductRow: async (id: string) => {
      const row = this.products.find((p) => p.id === id);
      if (!row) throw new Error('missing');
      return row;
    },
    updateProduct: async (id: string, patch: Record<string, unknown>) => {
      const row = this.products.find((p) => p.id === id)!;
      Object.assign(row, patch);
      return row;
    },
    notifyProductCreated: (id: string) => {
      this.notified.push(id);
    },
  };

  service() {
    return new PlmService(
      this.repo as never,
      this.catalog as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
    );
  }
}

const WOODEN = {
  name: 'Wooden Alphabet Puzzle – ABC Letter Puzzle Game for Kids',
  slug: 'wooden-alphabet-puzzle-abc-letter-puzzle-game-for-kids',
  categoryId: CATEGORY,
  brandId: '',
  basePrice: 149,
  compareAtPrice: '',
  gstRate: 18,
  hsnCode: '',
  shortDescription: '',
  description: '',
  isFeatured: false,
  isActive: false,
};

describe('PlmService.createDraftProduct', () => {
  let world: FakeWorld;
  beforeEach(() => {
    world = new FakeWorld();
  });

  it('Case A — creates a draft with no subcategory (empty optional fields become NULL)', async () => {
    const p = (await world.service().createDraftProduct({ ...WOODEN }, ADMIN)) as Row;
    expect(p.status).toBe('draft');
    expect(p.slug).toBe(WOODEN.slug);
    expect(world.products).toHaveLength(1);
    expect(world.notified).toEqual([p.id]);
    expect(world.drafts[0]!.data.brandId).toBeNull();
  });

  it('Case B — creates a draft with a valid subcategory of the chosen category', async () => {
    const p = (await world.service().createDraftProduct({ ...WOODEN, subcategoryId: SUBCATEGORY }, ADMIN)) as Row;
    expect(p.id).toBe('p-1');
  });

  it('Case E/F — refuses a subcategory that belongs to a different category (category changed after selection)', async () => {
    world.subcategories.set(SUBCATEGORY, 'some-other-category');
    await expect(world.service().createDraftProduct({ ...WOODEN, subcategoryId: SUBCATEGORY }, ADMIN)).rejects.toMatchObject({
      response: { fieldErrors: { subcategoryId: expect.stringMatching(/different category/) } },
    });
    expect(world.products).toHaveLength(0);
  });

  it('Case D — refuses an invalid brand id with a readable message', async () => {
    await expect(world.service().createDraftProduct({ ...WOODEN, brandId: 'garbage' }, ADMIN)).rejects.toMatchObject({
      response: { fieldErrors: { brandId: expect.stringMatching(/Brand is not a valid selection/) } },
    });
  });

  it('refuses a negative selling price before touching the database', async () => {
    await expect(world.service().createDraftProduct({ ...WOODEN, basePrice: -5 }, ADMIN)).rejects.toMatchObject({
      response: { fieldErrors: { basePrice: 'Selling price cannot be negative' } },
    });
    expect(world.atomicCalls).toBe(0);
  });

  it('Case H — the same admin creating the same draft twice reuses the first row (no duplicate product)', async () => {
    const svc = world.service();
    const first = (await svc.createDraftProduct({ ...WOODEN }, ADMIN)) as Row;
    const second = (await svc.createDraftProduct({ ...WOODEN, basePrice: 199 }, ADMIN)) as Row & { reused?: boolean };
    expect(second.id).toBe(first.id);
    expect(second.reused).toBe(true);
    expect(world.products).toHaveLength(1);
    // latest submission wins on the draft payload
    expect(world.drafts.find((d) => d.productId === first.id)!.data.basePrice).toBe('199.00');
  });

  it('Case H (race) — two simultaneous creates: the loser of the slug race reuses the winner instead of failing', async () => {
    const svc = world.service();
    world.raceOnce = () => {
      // The other request commits between our pre-check and our INSERT.
      world.products.push({
        id: 'p-race', name: WOODEN.name, slug: WOODEN.slug, status: 'draft',
        createdBy: ADMIN, createdAt: new Date(), categoryId: CATEGORY, basePrice: '149.00',
      });
    };
    const p = (await svc.createDraftProduct({ ...WOODEN }, ADMIN)) as Row & { reused?: boolean };
    expect(p.id).toBe('p-race');
    expect(p.reused).toBe(true);
    expect(world.products).toHaveLength(1);
  });

  it('Case G — a slug owned by a published product (or another admin) is a clean 409, not SQL', async () => {
    world.products.push({
      id: 'p-live', name: 'Wooden Alphabet & Number Puzzle (Set of 3)', slug: WOODEN.slug, status: 'published',
      createdBy: OTHER_ADMIN, createdAt: new Date(), categoryId: CATEGORY, basePrice: '200.00',
    });
    let err: unknown;
    try {
      await world.service().createDraftProduct({ ...WOODEN }, ADMIN);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ConflictException);
    expect(String(body(err).message)).toMatch(/already exists/);
    expect(JSON.stringify(body(err))).not.toMatch(/Failed query/);
    expect(world.products).toHaveLength(1);
  });

  it('requires name, category and selling price with field-level errors', async () => {
    await expect(world.service().createDraftProduct({ name: '', basePrice: '' }, ADMIN)).rejects.toMatchObject({
      response: {
        error: 'PRODUCT_VALIDATION_FAILED',
        fieldErrors: { name: expect.any(String), categoryId: expect.any(String), basePrice: expect.any(String) },
      },
    });
  });
});
