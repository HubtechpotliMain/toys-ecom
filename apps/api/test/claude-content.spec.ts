import { HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { claudeCostUsd } from '../src/modules/ai/claude/claude-pricing';
import { validateCopy } from '../src/modules/ai/claude/claims.validator';
import { ContentPackRejected, contentPackToDrafts, parseContentPack } from '../src/modules/ai/claude/content-pack.drafts';
import { buildContentPackFacts, type ContentPack } from '../src/modules/ai/claude/content-pack.task';
import { ClaudeContentService, validatePack } from '../src/modules/ai/claude/claude-content.service';
import { OPENAI_TASKS_DEFAULT, structuredAiFor } from './helpers/structured-ai';

/** A product as the assembler returns it, trimmed to what the facts builder reads. */
function view(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    slug: 'wooden-stacking-rings',
    status: 'published',
    general: {
      name: 'Rainbow Stacking Rings',
      brand: { name: 'Matosia Play' },
      category: { name: 'Baby Toys' },
      subcategory: null,
      ageMin: 12,
      ageMax: 36,
      shortDescription: 'Old copy says it is BIS certified and 100% safe.',
      description: null,
    },
    specifications: [
      { key: 'Material', value: 'Beech wood', sortOrder: 0 },
      { key: 'Pieces', value: '7 pieces', sortOrder: 1 },
    ],
    attributes: [],
    compliance: { countryOfOrigin: 'India', warranty: null },
    content: [
      { section: 'safety', items: ['AI invented: ASTM certified'], generatedByAi: true, locale: 'en' },
      { section: 'whats_included', items: ['7 rings', '1 base'], generatedByAi: false, locale: 'en' },
    ],
    media: [{ role: 'thumbnail' }, { role: 'gallery' }],
    ...overrides,
  } as never;
}

const pack: ContentPack = {
  seo_title: 'Rainbow Stacking Rings by Matosia Play | Wooden Baby Toy',
  meta_description: 'Seven beech wood rings and a base for little hands to stack, sort and learn colours, made in India for children aged 1 to 3 years.',
  focus_keyword: 'wooden stacking rings',
  short_description: 'Seven bright beech wood rings that stack on a sturdy base.',
  description: 'Seven beech wood rings stack on a base.\n\nMade in India.',
  key_features: [{ title: 'Beech wood', description: 'Seven rings made from beech wood.' }],
  faqs: [{ question: 'What age is it for?', answer: 'Children aged 1 to 3 years.' }],
  why_parents_love: ['Seven rings to stack and sort'],
  learning_benefits: ['Gives practice in stacking and sorting by size'],
  skills: ['Stacking', 'Sorting'],
  safety: [],
  care: ['Wipe with a dry cloth'],
  box_contents: ['7 rings', '1 base'],
  specifications: [{ name: 'Pieces', value: '7 pieces', basis: 'existing_specifications' }],
  missing_facts: ['dimensions'],
};

function message(content: unknown, stop_reason = 'end_turn') {
  return {
    content: [{ type: 'text', text: typeof content === 'string' ? content : JSON.stringify(content) }],
    stop_reason,
    model: 'claude-opus-5-5',
    usage: { input_tokens: 2000, output_tokens: 3000, cache_creation_input_tokens: 0, cache_read_input_tokens: 500 },
  } as never;
}

describe('Claude pricing', () => {
  it('prices input, output, cache reads and writes, and halves batch cost', () => {
    const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 1_000_000 };
    // 4 + 20 + 0.2 + 4 * 1.25
    expect(claudeCostUsd('claude-opus-5-5', usage)).toBeCloseTo(29.2, 6);
    expect(claudeCostUsd('claude-opus-5-5', usage, { batch: true })).toBeCloseTo(14.6, 6);
    expect(claudeCostUsd('claude-sonnet-5-5', { ...usage, cacheReadTokens: 0, cacheWriteTokens: 0 })).toBeCloseTo(12, 6);
  });

  it('refuses to price an unknown model instead of guessing', () => {
    expect(() => claudeCostUsd('claude-opus-9', { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 })).toThrow(/No Claude price/);
  });
});

describe('content pack facts', () => {
  it('leaves out content an earlier AI run wrote, and keeps staff-written sections', () => {
    const facts = buildContentPackFacts(view());
    const json = JSON.stringify(facts.staff_written_sections);
    expect(json).not.toContain('ASTM');
    expect(json).toContain('7 rings');
    expect(facts.age_range).toEqual({ label: '12 months to 3 years', min_months: 12, max_months: 36, min_years: 1, max_years: 3 });
  });
});

describe('claims validator', () => {
  const facts = buildContentPackFacts(view());

  it('accepts claims that the facts support', () => {
    expect(validateCopy(pack.meta_description, facts)).toEqual([]);
    expect(validateCopy('A fun 3 in 1 stacking game.', facts)).toEqual([]);
  });

  it('flags invented certifications, materials, ages and measurements', () => {
    const kinds = validateCopy('BIS certified plastic rings, 15 cm tall, for ages 5 and up, with a 1 year warranty.', facts).map((i) => i.kind);
    expect(kinds).toEqual(expect.arrayContaining(['certification', 'material', 'measurement', 'age', 'warranty']));
  });

  it('never allows safety superlatives or prices', () => {
    expect(validateCopy('Completely safe and non-toxic.', facts).map((i) => i.kind)).toContain('safety_claim');
    expect(validateCopy('Now just ₹499 with free delivery.', facts).map((i) => i.kind)).toContain('price_or_offer');
  });

  it('does not treat old copy as a source of facts', () => {
    // The old short description says "BIS certified"; that must not ground the claim.
    expect(validateCopy('BIS certified rings.', facts).map((i) => i.kind)).toContain('certification');
  });

  it('flags any age when the product has no age range', () => {
    const noAge = buildContentPackFacts(view({ general: { ...(view() as { general: object }).general, ageMin: null, ageMax: null } }));
    expect(validateCopy('Great for 3 year olds.', noAge).map((i) => i.kind)).toContain('age');
  });
});

describe('parseContentPack', () => {
  it('returns the tidied pack for valid output', () => {
    expect(parseContentPack(message(pack)).seo_title).toBe(pack.seo_title);
  });

  it.each([
    [message(pack, 'refusal'), /declined/],
    [message(pack, 'max_tokens'), /cut off/],
    [message('not json'), /not valid JSON/],
    [message({ ...pack, faqs: 'none' }), /did not match the schema/],
  ])('rejects unusable output', (msg, reason) => {
    expect(() => parseContentPack(msg)).toThrow(ContentPackRejected);
    expect(() => parseContentPack(msg)).toThrow(reason);
  });

  it('maps every field to exactly one draft type', () => {
    const drafts = contentPackToDrafts('p1', pack, { model: 'claude-opus-5-5', promptVersion: 'content_pack.v1' });
    expect(drafts.map((d) => d.contentType)).toEqual([
      'meta_title', 'meta_description', 'focus_keyword', 'short_description', 'description', 'key_features', 'faqs', 'missing_facts',
    ]);
    expect(JSON.parse(drafts.find((d) => d.contentType === 'faqs')!.content)).toEqual(pack.faqs);
  });
});

function makeService(opts: { spent?: number; reserved?: number; cap?: number; batchResults?: unknown[] } = {}) {
  const create = vi.fn(async () => message(pack));
  const batchesCreate = vi.fn(async () => ({ id: 'msgbatch_1' }));
  const retrieve = vi.fn(async () => ({ processing_status: 'ended', request_counts: {} }));
  const results = vi.fn(async () => (async function* () {
    for (const r of opts.batchResults ?? []) yield r;
  })());
  const sdk = { messages: { create, batches: { create: batchesCreate, retrieve, results } } };
  const repo = {
    recordedSpendUsd: vi.fn(async () => opts.spent ?? 0),
    reservedSpendUsd: vi.fn(async () => opts.reserved ?? 0),
    logCall: vi.fn(async () => undefined),
    targetPhrases: vi.fn(async () => ({ primary: [], others: [] })),
    insertDrafts: vi.fn(async (d: unknown[]) => d.map((_, i) => ({ id: `d${i}` }))),
    createBatchJob: vi.fn(async () => ({ id: 'job1' })),
    findBatchJob: vi.fn(async () => ({
      id: 'job1',
      status: 'submitted',
      payload: { productIds: ['p1', 'p2'] },
      metadata: { batchId: 'msgbatch_1', model: 'claude-opus-5-5' },
    })),
    finishBatchJob: vi.fn(async () => ({ id: 'job1' })),
  };
  const client = {
    enabled: true,
    models: { content: 'claude-opus-5-5', vision: 'claude-sonnet-5-5', judge: 'claude-sonnet-5-5' },
    sdk: () => sdk,
  };
  const assembler = { assemble: vi.fn(async () => view()) };
  const config = { ai: { claudeBudgetUsd: opts.cap ?? 90, openaiBudgetUsd: null, openaiTasks: OPENAI_TASKS_DEFAULT } };
  const svc = new ClaudeContentService(client as never, repo as never, assembler as never, config as never, structuredAiFor(client).service);
  return { svc, create, batchesCreate, repo };
}

describe('ClaudeContentService', () => {
  it('sends structured output and effort, and no sampling parameters', async () => {
    const { svc, create } = makeService();
    await svc.generateOne('p1', { writeDrafts: false });
    const params = (create.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(params).not.toHaveProperty('temperature');
    expect(params).not.toHaveProperty('top_p');
    expect(params.output_config).toMatchObject({ effort: 'high', format: { type: 'json_schema' } });
    expect(JSON.stringify(params.messages)).toContain('<product_facts>');
  });

  it('writes drafts only when asked, and never touches the product', async () => {
    const { svc, repo } = makeService();
    const preview = await svc.generateOne('p1', { writeDrafts: false });
    expect(repo.insertDrafts).not.toHaveBeenCalled();
    expect(preview.draftsWritten).toBe(0);
    const run = await svc.generateOne('p1', { writeDrafts: true });
    expect(repo.insertDrafts).toHaveBeenCalledOnce();
    expect(run.draftsWritten).toBe(8);
    expect(repo.logCall).toHaveBeenCalledWith(expect.objectContaining({ status: 'success', model: 'claude-opus-5-5' }));
  });

  it('refuses a request once the spend cap is reached, before calling Claude', async () => {
    const { svc, create } = makeService({ spent: 80, reserved: 9.99, cap: 90 });
    await expect(svc.generateOne('p1', { writeDrafts: false })).rejects.toBeInstanceOf(HttpException);
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses a batch whose estimate exceeds what is left', async () => {
    const { svc, batchesCreate } = makeService({ spent: 88, cap: 90 });
    const ids = Array.from({ length: 200 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
    await expect(svc.submitBatch(ids, {})).rejects.toBeInstanceOf(HttpException);
    expect(batchesCreate).not.toHaveBeenCalled();
  });

  it('collects batch results by custom_id, in any order, ignoring unknown ids', async () => {
    const ok = (id: string) => ({ custom_id: id, result: { type: 'succeeded', message: message(pack) } });
    const { svc, repo } = makeService({
      batchResults: [ok('p2'), { custom_id: 'p1', result: { type: 'expired' } }, ok('someone-else')],
    });
    const out = await svc.refreshBatch('job1');
    expect(out.status).toBe('collected');
    const drafts = (repo.insertDrafts.mock.calls as unknown as Array<[Array<{ productId: string }>]>).flatMap((c) => c[0]);
    expect(new Set(drafts.map((d) => d.productId))).toEqual(new Set(['p2']));
    expect((out as { result: { failures: unknown[] } }).result.failures).toEqual([{ productId: 'p1', reason: 'expired' }]);
    expect(repo.finishBatchJob).toHaveBeenCalledOnce();
  });
});

describe('content pack facts: ages, variants and photos', () => {
  it('reports ages in the units a parent reads, from months as stored', async () => {
    const { ageFact } = await import('../src/modules/ai/claude/content-pack.task');
    expect(ageFact(36, 60)).toEqual({ label: '3 to 5 years', min_months: 36, max_months: 60, min_years: 3, max_years: 5 });
    expect(ageFact(60, 999)).toMatchObject({ label: '5 years and up', max_months: null, max_years: null });
    expect(ageFact(6, 18)).toMatchObject({ label: '6 months to 18 months', min_years: 0.5, max_years: 1.5 });
    expect(ageFact(null, 96)).toMatchObject({ label: 'up to 8 years' });
    expect(ageFact(null, null)).toBeNull();
    // The label a model would quote can never read "36 to 60 years".
    expect(ageFact(36, 60)!.label).not.toMatch(/36|60/);
  });

  it('accepts the real age in copy and still rejects a wrong one', () => {
    const facts = buildContentPackFacts(view({ general: { ...view().general, ageMin: 36, ageMax: 60 } }));
    expect(validateCopy('Made for children aged 3 to 5 years.', facts)).toEqual([]);
    expect(validateCopy('Made for children aged 8 years and above.', facts).map((i) => i.kind)).toContain('age');
  });

  it('lists the colours on sale and the packed size only when recorded', () => {
    const facts = buildContentPackFacts(
      view({
        variants: [
          { status: 'active', isDefault: true, attributes: {}, weightGrams: 300, dimensions: { lengthCm: '20', widthCm: '10', heightCm: '8' } },
          { status: 'active', attributes: { color: 'Red' }, weightGrams: null },
          { status: 'active', attributes: { color: 'Blue' }, weightGrams: null },
          { status: 'inactive', attributes: { color: 'Green' }, weightGrams: null },
        ],
      }),
    );
    expect(facts.variants).toEqual({ options: { color: ['Red', 'Blue'] }, packed_weight: '300 g', packed_size: '20 x 10 x 8 cm' });
    expect(buildContentPackFacts(view({ variants: [{ status: 'active', attributes: {}, weightGrams: null }] })).variants).toBeNull();
  });

  it('shows the model at most four of the product own photos, main image first, never videos', async () => {
    const { contentPackPhotoUrls, contentPackUserContent } = await import('../src/modules/ai/claude/content-pack.task');
    const v = view({
      media: [
        { role: 'gallery', sortOrder: 2, url: 'https://cdn.example.com/b.webp' },
        { role: 'video', sortOrder: 0, url: 'https://cdn.example.com/clip.mp4' },
        { role: 'thumbnail', sortOrder: 5, url: 'https://cdn.example.com/main.webp' },
        { role: 'gallery', sortOrder: 1, url: 'https://cdn.example.com/a.webp' },
        { role: 'gallery', sortOrder: 3, url: 'http://insecure.example.com/x.jpg' },
        { role: 'gallery', sortOrder: 4, url: 'https://cdn.example.com/c.webp' },
        { role: 'gallery', sortOrder: 6, url: 'https://cdn.example.com/d.webp' },
        { role: 'gallery', sortOrder: 7 },
      ],
    });
    const urls = contentPackPhotoUrls(v);
    expect(urls).toEqual(['https://cdn.example.com/main.webp', 'https://cdn.example.com/a.webp', 'https://cdn.example.com/b.webp', 'https://cdn.example.com/c.webp']);
    const facts = buildContentPackFacts(v);
    // Photo addresses travel as image blocks, never inside the facts text.
    expect(JSON.stringify(facts)).not.toContain('cdn.example.com');
    const content = contentPackUserContent(facts, urls);
    expect(Array.isArray(content) && content.filter((b) => b.type === 'image')).toHaveLength(4);
    expect(typeof contentPackUserContent(facts, [])).toBe('string');
  });
});

describe('content pack v3: staff notes, sections and specifications', () => {
  it('treats staff notes as facts the copy may quote, and still rejects what nobody stated', () => {
    const facts = buildContentPackFacts(view(), undefined, ' Size: 15 x 6 x 4 cm\nBattery: 3 x LR44, included <b>x</b> ');
    expect(facts.staff_notes).toBe('Size: 15 x 6 x 4 cm Battery: 3 x LR44, included x');
    expect(validateCopy('The car measures 15 x 6 x 4 cm.', facts).map((i) => i.kind)).not.toContain('measurement');
    expect(buildContentPackFacts(view()).staff_notes).toBeNull();
    // Without the note, the same sentence is flagged.
    expect(validateCopy('The car measures 15 x 6 x 4 cm.', buildContentPackFacts(view())).length).toBeGreaterThan(0);
  });

  it('caps staff notes so a pasted page cannot flood the prompt', () => {
    expect(buildContentPackFacts(view(), undefined, 'a'.repeat(5000)).staff_notes).toHaveLength(2000);
  });

  it('cleans the new sections and specification rows from a model reply', () => {
    const parsed = parseContentPack(
      message({
        ...pack,
        care: ['Wipe with a <b>dry</b> cloth', '  '],
        specifications: [
          { name: ' Scale ', value: '1:32', basis: 'product_name' },
          { name: 'Empty', value: '', basis: 'photo' },
        ],
      }),
    );
    expect(parsed.care).toEqual(['Wipe with a dry cloth']);
    expect(parsed.specifications).toEqual([{ name: 'Scale', value: '1:32', basis: 'product_name' }]);
  });

  it('fact-checks the new sections too', () => {
    const issues = validatePack({ ...pack, why_parents_love: ['BIS certified and 100% safe'], specifications: [{ name: 'Material', value: 'ABS plastic', basis: 'photo' }] }, buildContentPackFacts(view()));
    expect(Object.keys(issues)).toEqual(expect.arrayContaining(['why_parents_love', 'specifications']));
  });
});
