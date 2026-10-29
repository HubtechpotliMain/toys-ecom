import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AiContentService } from '../src/modules/ai/services/ai-content.service';
import { SeoCatalogService } from '../src/modules/ai/services/seo-catalog.service';

type Draft = Record<string, unknown>;
const draft = (over: Draft = {}): Draft => ({
  id: 'd1', entityType: 'product', entityId: 'p1', contentType: 'meta_title',
  content: 'New title', status: 'draft', model: 'gpt-6.1-terra', ...over,
});

function setup(d: Draft | null = draft(), pimFails = false) {
  const calls: string[] = [];
  const repo = {
    findGeneratedContent: vi.fn(async () => d),
    getProductMeta: vi.fn(async () => ({ metaTitle: 'Old title', metaDescription: 'Old desc' })),
    approveGeneratedContent: vi.fn(async (_id: string, _by: string, edited?: string) => {
      calls.push('mark-approved');
      return [{ ...(d ?? {}), status: 'approved', ...(edited !== undefined ? { content: edited } : {}) }];
    }),
    rejectGeneratedContent: vi.fn(async () => (d ? [d] : [])),
    supersedeOlderDrafts: vi.fn(async () => []),
    updateProductContent: vi.fn(async () => []),
    updateProductImageAlt: vi.fn(async () => []),
    replaceProductTags: vi.fn(async () => undefined),
  };
  const pim = {
    upsertSeo: vi.fn(async () => {
      calls.push('apply');
      if (pimFails) throw new Error('db down');
      return {};
    }),
  };
  const audit = { recordSafe: vi.fn() };
  return { repo, pim, audit, calls, content: new AiContentService(repo as never, pim as never, audit as never) };
}

describe('approving AI SEO drafts', () => {
  // Root cause: approval wrote products.meta_* only, but the storefront reads product_seo
  // first (product-view.assembler: seo.metaTitle ?? p.metaTitle), so an existing product_seo
  // value hid the approved text.
  it('applies through the PIM path, then marks approved, supersedes old drafts and audits before/after', async () => {
    const { content, pim, repo, audit, calls } = setup();
    await content.approve('d1', 'admin-1');
    expect(pim.upsertSeo).toHaveBeenCalledWith('p1', { metaTitle: 'New title', generatedByAi: true });
    expect(calls).toEqual(['apply', 'mark-approved']);
    expect(repo.supersedeOlderDrafts).toHaveBeenCalledWith('product', 'p1', 'meta_title', 'd1');
    expect(audit.recordSafe).toHaveBeenCalledWith(
      { adminUserId: 'admin-1' },
      expect.objectContaining({
        action: 'ai_seo_draft_approved',
        oldValues: { meta_title: 'Old title' },
        newValues: expect.objectContaining({ meta_title: 'New title', editedByReviewer: false }),
      }),
    );
  });

  it('keeps a draft undecided (not "approved") when the write fails', async () => {
    const { content, repo } = setup(draft(), true);
    await expect(content.approve('d1', 'admin-1')).rejects.toThrow('db down');
    expect(repo.approveGeneratedContent).not.toHaveBeenCalled();
  });

  it('lets the reviewer edit before approving and stores what was actually approved', async () => {
    const { content, pim, repo, audit } = setup();
    await content.approve('d1', 'admin-1', '  Edited title  ');
    expect(pim.upsertSeo).toHaveBeenCalledWith('p1', { metaTitle: 'Edited title', generatedByAi: true });
    expect(repo.approveGeneratedContent).toHaveBeenCalledWith('d1', 'admin-1', 'Edited title');
    expect(audit.recordSafe).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ newValues: expect.objectContaining({ editedByReviewer: true }) }),
    );
  });

  it('writes meta_description the same way', async () => {
    const { content, pim } = setup(draft({ contentType: 'meta_description', content: 'Desc' }));
    await content.approve('d1', 'admin-1');
    expect(pim.upsertSeo).toHaveBeenCalledWith('p1', { metaDescription: 'Desc', generatedByAi: true });
  });

  it('refuses unknown or already decided drafts and applies nothing', async () => {
    for (const d of [null, draft({ status: 'approved' }), draft({ status: 'rejected' })]) {
      const { content, pim } = setup(d);
      await expect(content.approve('d1', 'admin-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(pim.upsertSeo).not.toHaveBeenCalled();
    }
  });

  it('rejects empty, HTML and over-long SEO text before touching the product', async () => {
    const { content, pim } = setup();
    await expect(content.approve('d1', 'a', '   ')).rejects.toBeInstanceOf(BadRequestException);
    await expect(content.approve('d1', 'a', '<script>alert(1)</script>')).rejects.toBeInstanceOf(BadRequestException);
    await expect(content.approve('d1', 'a', 'x'.repeat(256))).rejects.toBeInstanceOf(BadRequestException);
    expect(pim.upsertSeo).not.toHaveBeenCalled();
  });

  it('still applies image alt drafts to the image row', async () => {
    const { content, repo } = setup(draft({ entityType: 'product_image', contentType: 'alt_text', entityId: 'img1', content: 'Alt' }));
    await content.approve('d1', 'admin-1');
    expect(repo.updateProductImageAlt).toHaveBeenCalledWith('img1', 'Alt');
  });

  it('rejecting never touches live product fields and records who and why', async () => {
    const { content, pim, repo, audit } = setup();
    await content.reject('d1', 'admin-1', 'Too generic');
    expect(pim.upsertSeo).not.toHaveBeenCalled();
    expect(repo.updateProductContent).not.toHaveBeenCalled();
    expect(audit.recordSafe).toHaveBeenCalledWith(
      { adminUserId: 'admin-1' },
      expect.objectContaining({ action: 'ai_seo_draft_rejected', reason: 'Too generic' }),
    );
  });
});

describe('SeoCatalogService.reviewDrafts', () => {
  it('continues past a failing draft and reports it', async () => {
    const approve = vi.fn(async (id: string) => {
      if (id === 'bad') throw new NotFoundException('Draft not found or already reviewed');
    });
    const svc = new SeoCatalogService({ db: {} } as never, { approve, reject: vi.fn() } as never, {} as never);
    const out = await svc.reviewDrafts(['a', 'bad', 'c', 'a'], 'approve', 'admin-1');
    expect(approve).toHaveBeenCalledTimes(3); // duplicate id collapsed
    expect(out).toMatchObject({ action: 'approve', requested: 3, succeeded: 2 });
    expect(out.failed).toEqual([{ id: 'bad', ok: false, error: 'Draft not found or already reviewed' }]);
  });

  it('caps one review request at 200 drafts and passes the reject reason through', async () => {
    const reject = vi.fn(async () => undefined);
    const svc = new SeoCatalogService({ db: {} } as never, { approve: vi.fn(), reject } as never, {} as never);
    const out = await svc.reviewDrafts(Array.from({ length: 500 }, (_, i) => `id-${i}`), 'reject', 'a', 'Off brand');
    expect(out.requested).toBe(200);
    expect(reject).toHaveBeenCalledTimes(200);
    expect(reject).toHaveBeenCalledWith('id-0', 'a', 'Off brand');
  });
});

describe('SeoCatalogService.planBulk', () => {
  const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const row = (n: number, over: Draft = {}) => ({
    id: ID(n), name: `P${n}`, deleted_at: null, meta_title: '', meta_description: '', has_pending: false, in_flight: false, ...over,
  });
  const svcWith = (rows: Draft[]) => {
    const svc = new SeoCatalogService({ db: { execute: vi.fn(async () => rows) } } as never, {} as never, {} as never);
    return svc;
  };

  it('skips with a reason: in-flight, pending draft, already has SEO, deleted/unknown', async () => {
    const svc = svcWith([
      row(1),
      row(2, { in_flight: true }),
      row(3, { has_pending: true }),
      row(4, { meta_title: 'T', meta_description: 'D' }),
      row(5, { deleted_at: '2026-01-01' }),
    ]);
    const plan = await svc.planBulk([1, 2, 3, 4, 5, 6].map(ID), 'only_missing');
    expect(plan.eligible).toEqual([ID(1)]);
    expect(plan.skipped.map((s) => [s.id, s.reason])).toEqual([
      [ID(2), 'generation_in_progress'],
      [ID(3), 'draft_pending'],
      [ID(4), 'already_has_seo'],
      [ID(5), 'not_found'],
      [ID(6), 'not_found'],
    ]);
  });

  it('regenerates products that already have SEO only in "all" mode, never over a pending draft', async () => {
    const svc = svcWith([row(1, { meta_title: 'T', meta_description: 'D' }), row(2, { has_pending: true })]);
    const plan = await svc.planBulk([ID(1), ID(2)], 'all');
    expect(plan.eligible).toEqual([ID(1)]);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['draft_pending']);
  });

  it('ignores malformed ids and de-duplicates', async () => {
    const svc = svcWith([row(1)]);
    const plan = await svc.planBulk([ID(1), ID(1), 'not-a-uuid', "1'; DROP TABLE products;--"], 'only_missing');
    expect(plan.requested).toBe(1);
  });

  it('queues eligible products in chunks of 25 as separate jobs', async () => {
    const rows = Array.from({ length: 60 }, (_, i) => row(i + 1));
    const enqueue = vi.fn(async () => ({ id: `job-${enqueue.mock.calls.length}` }));
    const svc = new SeoCatalogService({ db: { execute: vi.fn(async () => rows) } } as never, {} as never, { enqueue } as never);
    const out = await svc.startBulk(rows.map((r) => String(r.id)), 'only_missing', 'admin-1');
    expect(enqueue).toHaveBeenCalledTimes(3);
    expect(enqueue.mock.calls.map((c) => (c[0] as { items: unknown[] }).items.length)).toEqual([25, 25, 10]);
    expect(out).toMatchObject({ queued: 60 });
    expect(out.jobIds).toHaveLength(3);
  });
});

describe('SeoCatalogService.listDrafts', () => {
  it('returns ONE item per product with its title and description drafts together', async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce([{ total: 2 }]) // distinct products
      .mockResolvedValueOnce([{ entity_id: 'p1' }, { entity_id: 'p2' }]) // page of products
      .mockResolvedValueOnce([
        { id: 'a', entity_id: 'p1', content_type: 'meta_title', content: 'T1', model: 'm', created_at: '2026-10-28T00:00:00Z', name: 'P1', slug: 'p1', status: 'published', product_updated_at: '2026-10-01T00:00:00Z', current_value: 'old t' },
        { id: 'b', entity_id: 'p1', content_type: 'meta_description', content: 'D1', model: 'm', created_at: '2026-10-28T00:00:00Z', name: 'P1', slug: 'p1', status: 'published', product_updated_at: '2026-10-29T00:00:00Z', current_value: null },
        { id: 'c', entity_id: 'p2', content_type: 'meta_title', content: 'T2', model: 'm', created_at: '2026-10-27T00:00:00Z', name: 'P2', slug: 'p2', status: 'published', product_updated_at: '2026-10-01T00:00:00Z', current_value: null },
      ]);
    const svc = new SeoCatalogService({ db: { execute } } as never, {} as never, {} as never);
    const out = await svc.listDrafts({});
    expect(out.total).toBe(2);
    expect(out.items).toHaveLength(2);
    expect(out.items[0]).toMatchObject({
      productId: 'p1',
      title: { id: 'a', proposed: 'T1', current: 'old t' },
      description: { id: 'b', proposed: 'D1', current: null },
      productChangedAfterDraft: true, // one draft is older than the product's last update
    });
    expect(out.items[1]).toMatchObject({ productId: 'p2', title: { id: 'c' }, productChangedAfterDraft: false });
    expect(out.items[1]!.description).toBeUndefined();
  });

  it('returns an empty page without a second query when nothing is waiting', async () => {
    const execute = vi.fn().mockResolvedValueOnce([{ total: 0 }]).mockResolvedValueOnce([]);
    const svc = new SeoCatalogService({ db: { execute } } as never, {} as never, {} as never);
    const out = await svc.listDrafts({});
    expect(out.items).toEqual([]);
    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe('SeoCatalogService.listProducts generation state', () => {
  const item = (id: string, over: Record<string, unknown> = {}) => ({
    id, name: id, slug: id, status: 'published', updated_at: '2026-10-01', category: 'C', category_id: 'c', brand: null,
    meta_title: '', meta_description: '', title_state: 'missing', description_state: 'missing',
    title_len: 0, description_len: 0, last_generated_at: null, last_approved_at: null, pending_drafts: 0, ...over,
  });

  it('tells the team what is happening to each product: generating, draft ready, failed, approved, never', async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce([{ total: 6 }])
      .mockResolvedValueOnce([
        item('running'),
        item('ready', { pending_drafts: 2, last_generated_at: '2026-10-29T08:00:00Z' }),
        item('broken'),
        item('recovered', { last_generated_at: '2026-10-29T09:00:00Z' }), // succeeded AFTER the failure
        item('live', { last_generated_at: '2026-10-28T00:00:00Z', last_approved_at: '2026-10-28T01:00:00Z' }),
        item('fresh'),
      ])
      .mockResolvedValueOnce([{ id: 'running' }, { id: 'ready' }]) // active jobs: 'ready' already produced its draft
      .mockResolvedValueOnce([
        { id: 'broken', error: 'openai: 401 Incorrect API key', completed_at: '2026-10-29T08:30:00Z' },
        { id: 'recovered', error: 'old failure', completed_at: '2026-10-29T08:30:00Z' },
      ]);
    const svc = new SeoCatalogService({ db: { execute } } as never, {} as never, {} as never);
    const out = (await svc.listProducts({})) as { items: Array<{ id: string; generationState: string; generationError: string | null }> };
    const by = Object.fromEntries(out.items.map((i) => [i.id, i]));
    expect(by.running!.generationState).toBe('generating');
    expect(by.ready!.generationState).toBe('draft_ready'); // draft wins over a still-running job
    expect(by.broken).toMatchObject({ generationState: 'failed', generationError: 'openai: 401 Incorrect API key' });
    expect(by.recovered!.generationState).toBe('generated'); // newer success hides the old failure
    expect(by.live!.generationState).toBe('approved');
    expect(by.fresh!.generationState).toBe('never');
  });
});
