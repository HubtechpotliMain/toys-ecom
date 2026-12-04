import { describe, expect, it, vi } from 'vitest';
import { AltGalleryService, AltRunStop } from '../src/modules/ai/claude/alt-gallery/alt-gallery.service';
import { AltBulkRunner, runPool } from '../src/modules/ai/claude/alt-gallery/alt-bulk.runner';
import { AltBulkService } from '../src/modules/ai/claude/alt-gallery/alt-bulk.service';
import { ImagePrepareError } from '../src/modules/ai/services/image-prepare';
import { OPENAI_TASKS_DEFAULT, selectionStub, structuredAiFor } from './helpers/structured-ai';
import { classifyAiError } from '../src/modules/ai/providers/failover.utils';
import type { AltTarget, ProductGallery } from '../src/modules/ai/claude/alt-gallery/alt-gallery.repository';

const PID = '11111111-1111-4111-8111-111111111111';
const prepared = { mimeType: 'image/jpeg' as const, data: 'QUJD', width: 1024, height: 768, sourceUrl: 'https://m/x.jpg', bytes: 3 };

const target = (n: number, alt: string | null = null): AltTarget => ({
  kind: 'asset',
  id: `00000000-0000-4000-8000-00000000000${n}`,
  position: n,
  url: `https://m/${n}.jpg`,
  variants: { small: `https://m/${n}-320.jpg` },
  currentAlt: alt,
  usageCount: 1,
  mirrorLegacyIds: [],
  width: 1500,
  height: 1500,
});

const gallery = (images: AltTarget[]): ProductGallery => ({ productId: PID, name: 'Monster Truck Friction Car', slug: 'monster-truck', status: 'published', images });

const view = {
  general: { name: 'Monster Truck Friction Car', brand: { name: 'Generic' }, category: { name: 'Vehicles' }, subcategory: { name: 'Cars' }, ageMin: 36, ageMax: 72, shortDescription: '', description: '' },
  specifications: [{ key: 'Material', value: 'Plastic' }],
  attributes: [],
  variants: [],
  compliance: null,
  content: [],
  media: [],
};

const answer = (images: Array<[string, string, Partial<Record<string, unknown>>?]>) => ({
  model: 'claude-opus-5-5',
  stop_reason: 'end_turn',
  usage: { input_tokens: 5_000, output_tokens: 900, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  content: [
    { type: 'thinking', thinking: '', signature: 'x' },
    {
      type: 'text',
      text: JSON.stringify({
        images: images.map(([id, alt, over]) => ({ image_id: id, alt_text: alt, decorative: false, view: 'main', confidence: 'high', issues: [], note_for_reviewer: '', ...(over ?? {}) })),
      }),
    },
  ],
});

function setup(opts: { images: AltTarget[]; replies: unknown[]; spentUsd?: number; prepareFails?: string[] }) {
  const drafts: Array<{ targetId: string; status: string; payload: Record<string, unknown> }> = [];
  const create = vi.fn();
  for (const r of opts.replies) {
    if (r instanceof Error) create.mockRejectedValueOnce(r);
    else create.mockResolvedValueOnce(r);
  }
  const repo = {
    galleries: async () => new Map([[PID, gallery(opts.images)]]),
    rows: async () => [],
    imageSpend: async () => ({ usd: opts.spentUsd ?? 0, calls: 0, inputTokens: 0, outputTokens: 0, products: 0 }),
    replaceDraft: async (d: { targetId: string; status: string; payload: Record<string, unknown> }) => {
      drafts.push(d);
      return `draft-${drafts.length}`;
    },
  };
  const claude = { enabled: true, sdk: () => ({ messages: { create } }) };
  const content = { assertWithinBudget: async () => undefined };
  const logs: unknown[] = [];
  const claudeRepo = { logCall: async (row: unknown) => void logs.push(row) };
  const assembler = { assemble: async () => view };
  const config = { ai: { altModel: 'claude-opus-5-5', altEffort: 'medium', altProvider: 'claude', altEnabled: true, altBudgetUsd: 80, altOpenaiBudgetUsd: null, altConcurrency: 2, anthropicApiKey: 'k', openaiTasks: OPENAI_TASKS_DEFAULT }, r2: { publicUrl: 'https://pub-x.r2.dev' } };
  const engine = new AltGalleryService(repo as never, claude as never, content as never, claudeRepo as never, assembler as never, config as never, structuredAiFor(claude).service, selectionStub() as never);
  const cache = {
    get: async (c: { url: string }) => {
      if (opts.prepareFails?.includes(c.url)) throw new ImagePrepareError('too_small', 'tiny');
      return prepared;
    },
  };
  return { engine, create, drafts, logs, cache };
}

describe('AltGalleryService.generateForProduct', () => {
  it('sends the whole gallery in one request, retries once with exact fixes, and saves one draft per photo', async () => {
    const { engine, create, drafts, logs, cache } = setup({
      images: [target(1), target(2), target(3)],
      replies: [
        answer([
          ['img-1', 'Red monster truck friction car with big black tyres, front view'],
          ['img-2', 'Red monster truck friction car with big black tyres, front view'],
          ['img-3', 'Truck'],
        ]),
        answer([
          ['img-1', 'Red monster truck friction car with big black tyres, front view'],
          ['img-2', 'Side view of the monster truck showing its raised suspension'],
          ['img-3', 'Monster truck in its retail box with a window on the front', { view: 'packaging' }],
        ]),
      ],
    });
    const r = await engine.generateForProduct(PID, { mode: 'all', cache: cache as never });
    expect(create).toHaveBeenCalledTimes(2);
    const firstReq = create.mock.calls[0]![0];
    expect(firstReq.messages[0].content.filter((b: { type: string }) => b.type === 'image')).toHaveLength(3);
    expect(firstReq.output_config).toMatchObject({ effort: 'medium', format: { type: 'json_schema' } });
    const retryText = create.mock.calls[1]![0].messages[0].content.at(-1).text as string;
    expect(retryText).toMatch(/img-2: same text as another photo/);
    expect(retryText).toMatch(/img-3: "Truck" is 5 characters/);
    expect(r).toMatchObject({ status: 'drafted', drafted: 3, needsManual: 0, retried: true });
    expect(drafts.map((d) => [d.targetId.slice(-1), d.status, d.payload.alt])).toEqual([
      ['1', 'draft', 'Red monster truck friction car with big black tyres, front view'],
      ['2', 'draft', 'Side view of the monster truck showing its raised suspension'],
      ['3', 'draft', 'Monster truck in its retail box with a window on the front'],
    ]);
    expect(drafts[2]!.payload).toMatchObject({ engine: 'gallery', view: 'packaging', productId: PID, target: { kind: 'asset', position: 3 } });
    // Two calls logged under module=image with real token usage and cost.
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({ module: 'image', feature: 'alt_gallery', status: 'success', inputTokens: 5000, outputTokens: 900 });
    expect(r.costUsd).toBeCloseTo(2 * (5000 * 4 + 900 * 20) / 1e6, 6);
  });

  it('marks a photo "needs manual" when it is still invalid after the retry, and saves no approvable draft for it', async () => {
    const { engine, drafts, cache } = setup({
      images: [target(1), target(2)],
      replies: [
        answer([['img-1', 'Red monster truck friction car, front view on white'], ['img-2', 'Photo of a truck']]),
        answer([['img-1', 'Red monster truck friction car, front view on white'], ['img-2', 'Image of a truck again']]),
      ],
    });
    const r = await engine.generateForProduct(PID, { mode: 'all', cache: cache as never });
    expect(r).toMatchObject({ drafted: 1, needsManual: 1 });
    expect(drafts[1]).toMatchObject({ status: 'needs_manual', payload: expect.objectContaining({ needsManualReason: expect.stringContaining('forbidden_prefix') }) });
  });

  it('turns an image that cannot be prepared into a needs-manual item and still drafts the rest', async () => {
    const { engine, create, drafts, cache } = setup({
      images: [target(1), target(2)],
      prepareFails: ['https://m/2.jpg'],
      replies: [answer([['img-1', 'Red monster truck friction car, front view on white']])],
    });
    const r = await engine.generateForProduct(PID, { mode: 'all', cache: cache as never });
    expect(create.mock.calls[0]![0].messages[0].content.filter((b: { type: string }) => b.type === 'image')).toHaveLength(1);
    expect(r).toMatchObject({ drafted: 1, needsManual: 1 });
    expect(drafts.find((d) => d.status === 'needs_manual')!.payload.needsManualReason).toBe('image_too_small');
  });

  it('only sends missing or weak photos in the default mode, and skips a product whose alt text is already good', async () => {
    const good = 'Red monster truck friction car with big black tyres, front view';
    const a = setup({ images: [target(1, good), target(2, 'IMG_2045.jpg')], replies: [answer([['img-2', 'Underside of the truck showing the friction motor and axles']])] });
    const r = await a.engine.generateForProduct(PID, { mode: 'only_missing_or_weak', cache: a.cache as never });
    expect(r.drafted).toBe(1);
    const sent = a.create.mock.calls[0]![0].messages[0].content.at(-1).text as string;
    expect(sent).toContain(good); // kept alt passed as context so the new one differs
    const b = setup({ images: [target(1, good)], replies: [] });
    expect(await b.engine.generateForProduct(PID, { mode: 'only_missing_or_weak', cache: b.cache as never })).toMatchObject({ status: 'skipped', skipReason: 'alt_good' });
    expect(b.create).not.toHaveBeenCalled();
  });

  it('stops the run when the credit is exhausted or the key is rejected', async () => {
    const credit = Object.assign(new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}'), { status: 400 });
    const a = setup({ images: [target(1)], replies: [credit] });
    await expect(a.engine.generateForProduct(PID, { mode: 'all', cache: a.cache as never })).rejects.toMatchObject({ kind: 'billing' });
    const auth = Object.assign(new Error('invalid x-api-key'), { status: 401, error: { error: { type: 'authentication_error' } } });
    const b = setup({ images: [target(1)], replies: [auth] });
    await expect(b.engine.generateForProduct(PID, { mode: 'all', cache: b.cache as never })).rejects.toMatchObject({ kind: 'auth' });
  });

  it('refuses to start a product that would take image spend past ALT_AI_BUDGET_USD, before calling Claude', async () => {
    const { engine, create, cache } = setup({ images: [target(1), target(2)], replies: [], spentUsd: 79.99 });
    await expect(engine.generateForProduct(PID, { mode: 'all', cache: cache as never })).rejects.toBeInstanceOf(AltRunStop);
    expect(create).not.toHaveBeenCalled();
  });

  it('never sends another provider model id to Claude', () => {
    const { engine } = setup({ images: [], replies: [] });
    (engine as unknown as { config: { ai: { altModel: string } } }).config.ai.altModel = 'gemini-3.6-flash';
    expect(engine.model).toBe('claude-opus-5-5');
  });
});

describe('AltBulkRunner', () => {
  function runner(opts: { results: Array<'ok' | 'stop' | 'fail'>; cancelAfter?: number; nextChunks?: string[][] }) {
    const updates: Array<Record<string, unknown>> = [];
    let calls = 0;
    const repo = {
      findJobById: async () => [{ status: opts.cancelAfter !== undefined && calls >= opts.cancelAfter ? 'cancelled' : 'processing' }],
      updateJob: async (_id: string, data: Record<string, unknown>) => void updates.push(data),
    };
    const engine = {
      generateForProduct: async (productId: string) => {
        const kind = opts.results[calls++] ?? 'ok';
        if (kind === 'stop') throw new AltRunStop('budget_reached', 'Alt-text budget reached');
        return { productId, name: productId, status: kind === 'fail' ? 'failed' : 'drafted', drafted: kind === 'ok' ? 2 : 0, needsManual: 0, costUsd: 0.05, inputTokens: 5000, outputTokens: 800, retried: false, drafts: [], error: kind === 'fail' ? 'x' : undefined };
      },
    };
    const config = { ai: { altConcurrency: 1 } };
    const r = new AltBulkRunner(repo as never, engine as never, config as never);
    const items = ['p1', 'p2', 'p3'].map((key) => ({ key, variables: {} }));
    const data = { jobId: 'job-1', jobType: 'bulk_image_alt', module: 'image', feature: 'alt_gallery', items } as never;
    const meta = { runId: 'run-1', mode: 'only_missing_or_weak', nextChunks: opts.nextChunks ?? [], chunkIndex: 0, chunkCount: 1 + (opts.nextChunks?.length ?? 0) };
    return { run: () => r.run(data, meta), updates, calls: () => calls };
  }

  it('ends the job as budget_reached and queues nothing more', async () => {
    const t = runner({ results: ['ok', 'stop', 'ok'], nextChunks: [['p4']] });
    const out = await t.run();
    expect(out).toEqual({ status: 'budget_reached', next: null });
    expect(t.calls()).toBe(2);
    expect(t.updates.at(-1)).toMatchObject({ status: 'budget_reached', error: 'Alt-text budget reached' });
  });

  it('stops before the next product when the job is cancelled', async () => {
    const t = runner({ results: ['ok', 'ok', 'ok'], cancelAfter: 1, nextChunks: [['p4']] });
    const out = await t.run();
    expect(out).toEqual({ status: 'cancelled', next: null });
    expect(t.calls()).toBe(1);
    expect(t.updates.some((u) => u.status === 'completed')).toBe(false);
  });

  it('records progress, cost and tokens, and hands back the next chunk', async () => {
    const t = runner({ results: ['ok', 'fail', 'ok'], nextChunks: [['p4', 'p5'], ['p6']] });
    const out = await t.run();
    expect(out.next).toMatchObject({ productIds: ['p4', 'p5'], nextChunks: [['p6']], chunkIndex: 1, runId: 'run-1' });
    const last = t.updates.at(-1)!;
    expect(last).toMatchObject({ status: 'completed', error: '1 of 3 products failed' });
    const progress = t.updates.filter((u) => u.result).at(-1)!;
    expect(progress).toMatchObject({ processedItems: 2, failedItems: 1, progress: 100, result: expect.objectContaining({ drafted: 4, inputTokens: 15000 }) });
  });

  it('never runs more products at once than the concurrency limit', async () => {
    let inFlight = 0;
    let peak = 0;
    await runPool([1, 2, 3, 4, 5, 6, 7], 3, async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
    }, () => false);
    expect(peak).toBe(3);
  });
});

describe('AltBulkService.plan', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'].map((c) => `${c.repeat(8)}-0000-4000-8000-000000000000`);
  const g = (id: string, images: AltTarget[]): ProductGallery => ({ productId: id, name: `Toy ${id.slice(0, 1)}`, slug: id, status: 'published', images });
  const good = 'Wooden stacking rings toy with five colourful rings, front view';
  const repo = {
    galleries: async () =>
      new Map([
        [ids[0]!, g(ids[0]!, [target(1)])],
        [ids[1]!, g(ids[1]!, [target(1)])],
        [ids[2]!, g(ids[2]!, [])],
        [ids[3]!, g(ids[3]!, [target(1, good)])],
        [ids[4]!, g(ids[4]!, [target(1), target(2, 'IMG_1.jpg'), target(3, good)])],
      ]),
    productsInActiveJobs: async () => new Set([ids[0]!]),
    draftStats: async () => new Map([[ids[1]!, { pending: 2, needsManual: 0, lastRunAt: null }]]),
  };
  const engine = {
    model: 'claude-opus-5-5',
    effort: 'medium',
    enabled: true,
    modelFor: () => 'claude-opus-5-5',
    effortFor: () => 'medium',
    budget: async () => ({ capUsd: 80, spentUsd: 1, remainingUsd: 79 }),
    systemPrompt: async () => ({ version: 'alt_gallery.v1', source: 'builtin' }),
    selectTargets: (gal: ProductGallery, mode: string) => AltGalleryService.prototype.selectTargets.call({}, gal, mode as never),
    assertEnabled: () => undefined,
  };

  it('lists eligible products with a cost estimate and every skip reason, without calling the AI', async () => {
    const svc = new AltBulkService(repo as never, engine as never, {} as never);
    const plan = await svc.plan({ productIds: ids });
    expect(plan.skipped.map((s) => s.reason)).toEqual(['job_running', 'draft_waiting', 'no_images', 'alt_good']);
    expect(plan.eligible).toEqual([expect.objectContaining({ productId: ids[4], images: 2 })]);
    expect(plan.totals).toMatchObject({ products: 1, images: 2, jobs: 1 });
    expect(plan.totals.estimatedUsd).toBeGreaterThan(0);
    expect(plan.fitsBudget).toBe(true);
    const all = await svc.plan({ productIds: [ids[3]!, ids[4]!], mode: 'all' });
    expect(all.eligible.map((e) => e.images)).toEqual([1, 3]);
  });

  it('refuses to start a run the remaining budget cannot cover', async () => {
    const poor = { ...engine, budget: async () => ({ capUsd: 80, spentUsd: 79.999, remainingUsd: 0.001 }) };
    const jobs = { enqueue: vi.fn() };
    const svc = new AltBulkService(repo as never, poor as never, jobs as never);
    await expect(svc.start({ productIds: ids })).rejects.toThrow(/only \$0.001 of the alt-text budget/);
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });

  it('queues the first 25-product chunk and carries the rest in the job metadata', async () => {
    const many = Array.from({ length: 60 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`);
    const bigRepo = {
      galleries: async () => new Map(many.map((id) => [id, g(id, [target(1)])])),
      productsInActiveJobs: async () => new Set<string>(),
      draftStats: async () => new Map(),
    };
    const jobs = { enqueue: vi.fn(async () => ({ id: 'job-1' })) };
    const svc = new AltBulkService(bigRepo as never, { ...engine, budget: async () => ({ capUsd: 80, spentUsd: 0, remainingUsd: 80 }) } as never, jobs as never);
    const res = await svc.start({ productIds: many });
    expect(res).toMatchObject({ products: 60, jobs: 3 });
    const arg = (jobs.enqueue.mock.calls[0] as unknown as [{ items: unknown[]; metadata: { nextChunks: string[][] } }])[0];
    expect(arg.items).toHaveLength(25);
    expect(arg.metadata.nextChunks.map((c) => c.length)).toEqual([25, 10]);
  });
});

describe('gateway error classification knows Anthropic errors', () => {
  it.each([
    ['400 {"error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}', 'billing', true],
    ['401 {"error":{"type":"authentication_error","message":"invalid x-api-key"}}', 'auth', true],
    ['529 {"error":{"type":"overloaded_error","message":"Overloaded"}}', 'overloaded', false],
    ['429 {"error":{"type":"rate_limit_error","message":"Number of request tokens has exceeded your per-minute rate limit"}}', 'rate_limit', false],
  ])('%s', (msg, kind, permanent) => {
    expect(classifyAiError(new Error(msg))).toMatchObject({ kind, permanent });
  });
});
