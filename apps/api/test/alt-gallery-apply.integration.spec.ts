/**
 * Approve → storefront, against a real Postgres engine (PGlite, in memory).
 *
 * Opt-in: PGlite is not a dependency of this repo. Point PGLITE_MODULE at an
 * installed copy's entry file to run it, e.g.
 *   $env:PGLITE_MODULE = 'C:/path/node_modules/@electric-sql/pglite/dist/index.js'
 *   npx vitest run test/alt-gallery-apply.integration.spec.ts
 * Without it the suite is skipped (CI stays green, nothing is downloaded).
 *
 * It proves the claims the unit tests cannot: the SQL in AltApplyService and
 * AltGalleryRepository runs, approval updates the row media-resolver.service.ts
 * serves (PIM and legacy-only), re-running supersedes drafts, and a failed
 * write leaves the draft undecided.
 */
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pg-proxy';
import { AltGalleryRepository } from '../src/modules/ai/claude/alt-gallery/alt-gallery.repository';
import { AltApplyService } from '../src/modules/ai/claude/alt-gallery/alt-apply.service';
import { AltGalleryReviewService } from '../src/modules/ai/claude/alt-gallery/alt-gallery-review.service';
import { MediaResolverService } from '../src/modules/pim/media-resolver.service';

const MODULE = process.env.PGLITE_MODULE;

const DDL = `
CREATE TABLE products (id uuid PRIMARY KEY, name varchar(255) NOT NULL, slug varchar(255) NOT NULL, status varchar(30) NOT NULL DEFAULT 'published',
  category_id uuid, subcategory_id uuid, brand_id uuid, created_at timestamptz DEFAULT now(), deleted_at timestamptz);
CREATE TABLE media_assets (id uuid PRIMARY KEY, public_url text NOT NULL, mime_type varchar(100) NOT NULL DEFAULT 'image/jpeg', alt_text text,
  width int, height int, blur_hash varchar(255), trashed_at timestamptz, deleted_at timestamptz, updated_by uuid, updated_at timestamptz);
CREATE TABLE product_media (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL, asset_id uuid NOT NULL, role varchar(40) NOT NULL DEFAULT 'gallery',
  variant_id uuid, sort_order int NOT NULL DEFAULT 0, created_at timestamptz DEFAULT now());
CREATE TABLE media_variants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), asset_id uuid NOT NULL, variant_type varchar(30) NOT NULL, public_url text NOT NULL);
CREATE TABLE product_images (id uuid PRIMARY KEY, product_id uuid NOT NULL, variant_id uuid, url text NOT NULL, alt varchar(255), width int, height int,
  blur_hash varchar(100), sort_order int NOT NULL DEFAULT 0, updated_at timestamptz);
CREATE TABLE ai_generated_content (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_type varchar(50) NOT NULL, entity_id uuid NOT NULL,
  content_type varchar(50) NOT NULL, content text NOT NULL, status varchar(20) NOT NULL DEFAULT 'draft', prompt_version varchar(20), model varchar(50),
  token_count int, approved_by uuid, approved_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE ai_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_type varchar(50) NOT NULL, status varchar(20) NOT NULL DEFAULT 'pending', payload jsonb, metadata jsonb);
CREATE TABLE ai_request_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider varchar(40), module varchar(50), estimated_cost numeric(12,6), prompt_tokens int, completion_tokens int, metadata jsonb);
CREATE TABLE media_asset_usages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), asset_id uuid NOT NULL, entity_type varchar(60) NOT NULL, entity_id uuid NOT NULL, field varchar(60) NOT NULL);
CREATE TABLE categories (id uuid PRIMARY KEY, name varchar(100));
CREATE TABLE brands (id uuid PRIMARY KEY, name varchar(100));
`;

const PIM = '10000000-0000-4000-8000-000000000001';
const LEGACY = '20000000-0000-4000-8000-000000000002';
const SHARED = '30000000-0000-4000-8000-000000000003';
const A1 = 'a0000000-0000-4000-8000-000000000001';
const A2 = 'a0000000-0000-4000-8000-000000000002';
const L1 = 'b0000000-0000-4000-8000-000000000001';
const L2 = 'b0000000-0000-4000-8000-000000000002';
const MIRROR = 'c0000000-0000-4000-8000-000000000001';

describe.skipIf(!MODULE)('alt approval reaches the storefront media resolver (PGlite)', () => {
  let drizzleDb: ReturnType<typeof drizzle>;
  let repo: AltGalleryRepository;
  let apply: AltApplyService;
  let review: AltGalleryReviewService;
  let resolver: MediaResolverService;
  const revalidated: string[] = [];
  const audits: unknown[] = [];

  beforeAll(async () => {
    const { PGlite } = (await import(pathToFileURL(MODULE!).href)) as {
      PGlite: new () => { exec(sql: string): Promise<unknown>; query(sql: string, params: unknown[], opts?: { rowMode?: 'array' | 'object' }): Promise<{ rows: unknown[] }> };
    };
    const client = new PGlite();
    await client.exec(DDL);
    await client.exec(`
      INSERT INTO products (id, name, slug) VALUES ('${PIM}', 'Monster Truck Friction Car', 'monster-truck'), ('${LEGACY}', 'Wooden Stacking Rings', 'stacking-rings'), ('${SHARED}', 'Monster Truck Twin Pack', 'truck-twin');
      INSERT INTO media_assets (id, public_url, alt_text) VALUES ('${A1}', 'https://m/truck-1.jpg', NULL), ('${A2}', 'https://m/truck-2.jpg', 'IMG_2045.jpg');
      INSERT INTO product_media (product_id, asset_id, role, sort_order) VALUES ('${PIM}', '${A1}', 'thumbnail', 0), ('${PIM}', '${A2}', 'gallery', 1), ('${SHARED}', '${A1}', 'gallery', 0);
      INSERT INTO media_variants (asset_id, variant_type, public_url) VALUES ('${A1}', 'small', 'https://m/truck-1-320.jpg');
      INSERT INTO product_images (id, product_id, url, alt, sort_order) VALUES ('${L1}', '${LEGACY}', 'https://m/rings-1.jpg', NULL, 0), ('${L2}', '${LEGACY}', 'https://m/rings-2.jpg', 'Wooden Stacking Rings', 1),
        ('${MIRROR}', '${PIM}', 'https://m/truck-1.jpg', NULL, 0);
    `);
    // pg-proxy: drizzle hands us SQL + params; 'all' wants array rows, 'execute' object rows.
    drizzleDb = drizzle(async (text, params, method) => {
      const r = await client.query(text, params as unknown[], { rowMode: method === 'all' ? 'array' : 'object' });
      return { rows: r.rows as never };
    });
    // pg-proxy has no transactions; PGlite is one session, so BEGIN/COMMIT gives the real semantics.
    (drizzleDb as unknown as { transaction: unknown }).transaction = async (fn: (tx: unknown) => Promise<unknown>) => {
      await client.exec('BEGIN');
      try {
        const out = await fn(drizzleDb);
        await client.exec('COMMIT');
        return out;
      } catch (err) {
        await client.exec('ROLLBACK');
        throw err;
      }
    };
    const wrapper = { db: drizzleDb } as never;
    repo = new AltGalleryRepository(wrapper);
    const cache = { onProductWrite: async (_by: string, pid: string) => void revalidated.push(pid) };
    const audit = { recordSafe: (_a: unknown, e: unknown) => void audits.push(e) };
    apply = new AltApplyService(repo, audit as never, cache as never, { publishProductUpsert: async () => undefined } as never);
    review = new AltGalleryReviewService(repo, apply);
    resolver = new MediaResolverService(wrapper);
  });

  it('loads galleries the way the storefront does: PIM first, legacy only when there is no PIM media', async () => {
    const g = await repo.galleries([PIM, LEGACY]);
    expect(g.get(PIM)!.images.map((i) => [i.kind, i.id, i.usageCount, i.mirrorLegacyIds])).toEqual([
      ['asset', A1, 2, [MIRROR]],
      ['asset', A2, 1, []],
    ]);
    expect(g.get(PIM)!.images[0]!.variants.small).toBe('https://m/truck-1-320.jpg');
    expect(g.get(LEGACY)!.images.map((i) => [i.kind, i.id, i.currentAlt])).toEqual([
      ['legacy', L1, null],
      ['legacy', L2, 'Wooden Stacking Rings'],
    ]);
    expect(await repo.locateImage(MIRROR)).toEqual({ productId: PIM, kind: 'asset', targetId: A1 });
    expect(await repo.locateImage(L1)).toEqual({ productId: LEGACY, kind: 'legacy', targetId: L1 });
  });

  it('PIM product: approving a draft updates media_assets, mirrors the legacy row, revalidates every product using the asset', async () => {
    const draftId = await repo.replaceDraft({ kind: 'asset', targetId: A1, status: 'draft', payload: { engine: 'gallery', alt: 'Red monster truck friction car with big black tyres, front view', productId: PIM, confidence: 'high', issues: [], warnings: [], flags: [], target: { position: 1 } }, model: 'claude-opus-5-5', promptVersion: 'alt_gallery.v1', tokenCount: 0 });
    const res = await review.approve(draftId!, { userId: undefined });
    expect(res.productIds.sort()).toEqual([PIM, SHARED].sort());
    expect(res.legacyRowsUpdated).toBe(1);
    expect(revalidated).toEqual(expect.arrayContaining([PIM, SHARED]));
    expect(audits.at(-1)).toMatchObject({ action: 'ai_alt_approved', oldValues: { alt: null }, newValues: { alt: 'Red monster truck friction car with big black tyres, front view' } });

    const served = (await resolver.resolveMedia([PIM])).get(PIM)!;
    expect(served.items.find((i) => i.assetId === A1)!.alt).toBe('Red monster truck friction car with big black tyres, front view');
    const shared = (await resolver.resolveMedia([SHARED])).get(SHARED)!;
    expect(shared.items[0]!.alt).toBe('Red monster truck friction car with big black tyres, front view');
    const [draft] = await repo.rows(drizzleSql(`SELECT status, content FROM ai_generated_content WHERE id = '${draftId}'`));
    expect(draft!.status).toBe('approved');
    expect(JSON.parse(String(draft!.content))).toMatchObject({ previous: null, appliedVia: 'bulk_review' });
  });

  it('legacy-only product: approving updates product_images.alt, which the resolver then serves', async () => {
    const draftId = await repo.replaceDraft({ kind: 'legacy', targetId: L2, status: 'draft', payload: { alt: 'Wooden stacking rings toy with five colourful rings on a pole', productId: LEGACY }, model: 'm', promptVersion: 'v', tokenCount: 0 });
    await review.approve(draftId!, { alt: 'Wooden stacking rings toy with five rainbow rings on a pole' });
    const served = (await resolver.resolveMedia([LEGACY])).get(LEGACY)!;
    expect(served.items.map((i) => i.alt)).toEqual([null, 'Wooden stacking rings toy with five rainbow rings on a pole']);
  });

  it('re-running a product supersedes its undecided drafts instead of duplicating them', async () => {
    await repo.replaceDraft({ kind: 'asset', targetId: A2, status: 'draft', payload: { alt: 'First try at the side view of the truck', productId: PIM }, model: 'm', promptVersion: 'v', tokenCount: 0 });
    await repo.replaceDraft({ kind: 'asset', targetId: A2, status: 'needs_manual', payload: { alt: '', productId: PIM, needsManualReason: 'image_too_small' }, model: 'm', promptVersion: 'v', tokenCount: 0 });
    const latest = await repo.replaceDraft({ kind: 'asset', targetId: A2, status: 'draft', payload: { alt: 'Side view of the monster truck showing its raised suspension', productId: PIM, target: { position: 2 } }, model: 'm', promptVersion: 'v', tokenCount: 0 });
    const rows = await repo.rows(drizzleSql(`SELECT id, status FROM ai_generated_content WHERE entity_id = '${A2}' ORDER BY created_at, status`));
    expect(rows.filter((r) => r.status === 'draft' || r.status === 'needs_manual').map((r) => String(r.id))).toEqual([latest]);
    expect(rows.filter((r) => r.status === 'superseded')).toHaveLength(2);
    const page = await review.review({ productId: PIM });
    expect(page.products[0]!.images.map((i) => [i.newAlt, i.currentAlt])).toEqual([['Side view of the monster truck showing its raised suspension', 'IMG_2045.jpg']]);
  });

  it('a draft decided meanwhile rolls the alt write back and leaves the image unchanged', async () => {
    const draftId = await repo.replaceDraft({ kind: 'asset', targetId: A2, status: 'draft', payload: { alt: 'Underside of the monster truck showing the friction motor', productId: PIM }, model: 'm', promptVersion: 'v', tokenCount: 0 });
    await review.reject(draftId!, 'not accurate');
    await expect(apply.applyApprovedAlt({ kind: 'asset', id: A2 }, 'Underside of the monster truck showing the friction motor', undefined, { draftId: draftId!, source: 'bulk_review' })).rejects.toThrow(/already approved, rejected or replaced/);
    const [asset] = await repo.rows(drizzleSql(`SELECT alt_text FROM media_assets WHERE id = '${A2}'`));
    expect(asset!.alt_text).toBe('IMG_2045.jpg');
  });

  it('a decorative image is stored as an empty alt, which the resolver serves as "" (rendered alt="")', async () => {
    await apply.applyApprovedAlt({ kind: 'asset', id: A2 }, '', undefined, { source: 'media_library', decorative: true });
    const served = (await resolver.resolveMedia([PIM])).get(PIM)!;
    expect(served.items.find((i) => i.assetId === A2)!.alt).toBe('');
  });

  it('catalogue, plan and report SQL runs on Postgres: filters, draft stats, active jobs, spend, quality report, usage', async () => {
    const run = (q: string) => repo.rows(drizzleSql(q));
    await run(`INSERT INTO ai_jobs (job_type, status, payload) VALUES ('bulk_image_alt', 'processing', '{"items":[{"key":"${LEGACY}","variables":{}}]}')`);
    await run(`INSERT INTO ai_request_logs (provider, module, estimated_cost, prompt_tokens, completion_tokens, metadata) VALUES ('claude', 'image', 0.051, 6000, 900, '{"productId":"${PIM}"}'), ('claude', 'product', 1.5, 1, 1, '{}')`);
    await run(`INSERT INTO categories (id, name) VALUES ('${SHARED}', 'Vehicles')`);
    await run(`INSERT INTO media_asset_usages (asset_id, entity_type, entity_id, field) VALUES ('${A2}', 'category', '${SHARED}', 'image')`);
    expect(await repo.filteredProductIds({ status: 'published', search: 'truck', limit: 10 })).toEqual(expect.arrayContaining([PIM, SHARED]));
    expect(await repo.filteredProductIds({ status: 'published', productIds: [LEGACY], limit: 10 })).toEqual([LEGACY]);
    expect([...(await repo.productsInActiveJobs())]).toEqual([LEGACY]);
    // Earlier tests decided every PIM draft, so nothing is pending until this one.
    expect((await repo.draftStats([PIM])).get(PIM)).toMatchObject({ pending: 0 });
    const flagged = await repo.replaceDraft({ kind: 'asset', targetId: A1, status: 'draft', payload: { alt: 'Monster truck box with a watermark across the front', productId: PIM, issues: ['watermark', 'blurry'], note: 'shop watermark', target: { position: 1 } }, model: 'm', promptVersion: 'v', tokenCount: 0 });
    expect(flagged).toBeTruthy();
    expect((await repo.draftStats([PIM, LEGACY])).get(PIM)).toMatchObject({ pending: 1, needsManual: 0 });
    expect(await repo.imageSpend()).toMatchObject({ usd: 0.051, calls: 1, inputTokens: 6000, outputTokens: 900, products: 1 });
    expect(await repo.assetUsage(A2)).toEqual(['category "Vehicles" (image)']);
    const report = await review.qualityReport();
    expect(report.map((g) => [g.issue, g.count, g.merchantCenterRisk])).toEqual([['watermark', 1, true], ['blurry', 1, false]]);
    expect(report[0]!.images[0]).toMatchObject({ productName: 'Monster Truck Friction Car', position: 1, note: 'shop watermark' });
    expect((await review.qualityCsv()).split(String.fromCharCode(10))[1]).toContain('"watermark","true","Monster Truck Friction Car"');
  });
});

function drizzleSql(text: string) {
  // Raw text for read-back assertions only (ids are constants above).
  return sql.raw(text);
}
