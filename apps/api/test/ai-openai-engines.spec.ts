import { HttpException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaudeContentService } from '../src/modules/ai/claude/claude-content.service';
import { ClaudeAutomationService } from '../src/modules/ai/claude/claude-automation.service';
import { parseContentPack } from '../src/modules/ai/claude/content-pack.drafts';
import type { ContentPack } from '../src/modules/ai/claude/content-pack.task';
import { parseGalleryMessage } from '../src/modules/ai/claude/alt-gallery/alt-gallery.prompt';
import { checkGallery } from '../src/modules/ai/claude/alt-gallery/alt-gallery.validate';
import { isHighConfidence } from '../src/modules/ai/claude/alt-gallery/alt-gallery-review.service';
import { parseAltTextAnswer } from '../src/modules/ai/claude/claude-alt-text.io';
import { scheduleClaudeAutoDraft } from '../src/common/claude-auto-draft';
import { OpenAiStructuredClient } from '../src/modules/ai/structured/openai-structured.client';
import { asMessageLike } from '../src/modules/ai/structured/structured-ai.types';
import { OPENAI_TASKS_DEFAULT, structuredAiFor } from './helpers/structured-ai';

/** What OpenAI Structured Outputs returns: the JSON text only, no thinking blocks. */
const plain = (value: unknown, stop: 'end' | 'refusal' | 'max_tokens' = 'end') => asMessageLike({ text: JSON.stringify(value), stop });

function productView() {
  return {
    id: 'p1',
    slug: 'rainbow-stacking-rings',
    status: 'published',
    general: {
      name: 'Rainbow Stacking Rings',
      brand: { name: 'Matosia Play' },
      category: { name: 'Baby Toys' },
      subcategory: null,
      ageMin: 12,
      ageMax: 36,
      shortDescription: null,
      description: null,
    },
    specifications: [{ key: 'Material', value: 'Beech wood', sortOrder: 0 }],
    attributes: [],
    compliance: { countryOfOrigin: 'India', warranty: null },
    content: [],
    media: [{ role: 'thumbnail' }],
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
  skills: ['Stacking'],
  safety: [],
  care: ['Wipe with a dry cloth'],
  box_contents: ['7 rings', '1 base'],
  specifications: [{ name: 'Material', value: 'Beech wood', basis: 'existing_specifications' }],
  missing_facts: ['dimensions'],
};

function openAiCompletion(content: unknown) {
  return {
    id: 'chatcmpl-1',
    model: 'gpt-6.2-sol',
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(content), refusal: null } }],
    usage: { prompt_tokens: 3000, completion_tokens: 2500, prompt_tokens_details: { cached_tokens: 0 } },
  };
}

/** The content engine with OpenAI selected and Claude out of the picture. */
function openAiContentEngine(reply: unknown) {
  const create = vi.fn().mockResolvedValue(openAiCompletion(reply));
  const claudeCreate = vi.fn();
  const claude = { enabled: false, models: { content: 'claude-opus-5-5', vision: 'claude-sonnet-5-5', judge: 'claude-sonnet-5-5' }, sdk: () => ({ messages: { create: claudeCreate } }) };
  const config = { ai: { enabled: true, openaiApiKey: 'sk-test', openaiVisionDetail: 'high', claudeBudgetUsd: 90, openaiBudgetUsd: null, openaiTasks: OPENAI_TASKS_DEFAULT } };
  const openai = new OpenAiStructuredClient(config as never);
  openai.useSdk({ chat: { completions: { create } } } as never);
  const repo = {
    recordedSpendUsd: vi.fn(async () => 0),
    reservedSpendUsd: vi.fn(async () => 0),
    logCall: vi.fn(async () => undefined),
    targetPhrases: vi.fn(async () => ({ primary: [], others: [] })),
    insertDrafts: vi.fn(async (d: unknown[]) => d.map((_, i) => ({ id: `d${i}` }))),
  };
  const assembler = { assemble: vi.fn(async () => productView()) };
  const { service } = structuredAiFor(claude, { provider: 'openai', usable: ['openai'], openai });
  const content = new ClaudeContentService(claude as never, repo as never, assembler as never, config as never, service);
  return { content, repo, create, claudeCreate, config };
}

describe('auto-draft with OpenAI selected', () => {
  it('drafts a new product on OpenAI, tags the drafts and the log with openai, and never calls Claude', async () => {
    const { content, repo, create, claudeCreate } = openAiContentEngine(pack);
    const rows = [
      [{ id: 'p1', has_name: true, has_category: true, description_chars: 0, images: 2, drafts: 0 }],
      [{ n: 0 }],
    ];
    const drizzle = { db: { execute: vi.fn(async () => rows.shift() ?? []) } };
    const selection = { configured: (p: string) => p === 'openai' };
    const config = { ai: { claudeAutoDraft: true, claudeAutoDraftDailyLimit: 25 } };
    const automation = new ClaudeAutomationService(drizzle as never, {} as never, config as never, { enabled: false } as never, content, {} as never, selection as never);

    const result = await automation.autoDraft('p1');

    expect(result).toMatchObject({ draft: true, draftsWritten: 8 });
    expect(claudeCreate).not.toHaveBeenCalled();
    const params = create.mock.calls[0]![0] as Record<string, any>;
    expect(params.model).toBe('gpt-6.2-sol');
    expect(params.reasoning_effort).toBe('medium');
    expect(params.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true } });
    expect(repo.insertDrafts).toHaveBeenCalledWith(expect.any(Array), 'openai');
    expect(repo.logCall).toHaveBeenCalledWith(expect.objectContaining({ provider: 'openai', status: 'success', model: 'gpt-6.2-sol' }));
    expect((repo.logCall.mock.calls[0] as unknown as [{ metadata: { trigger: string } }])[0].metadata.trigger).toBe('auto');
  });

  it('is skipped when neither provider is configured', async () => {
    const { content } = openAiContentEngine(pack);
    const drizzle = { db: { execute: vi.fn(async () => [{ id: 'p1', has_name: true, has_category: true, description_chars: 0, images: 2, drafts: 0, n: 0 }]) } };
    const automation = new ClaudeAutomationService(drizzle as never, {} as never, { ai: { claudeAutoDraft: true, claudeAutoDraftDailyLimit: 25 } } as never, {} as never, content, {} as never, { configured: () => false } as never);
    expect((await automation.autoDraft('p1')).draft).toBe(false);
  });

  it('stops before calling OpenAI when the OpenAI spend cap is reached', async () => {
    const { content, create, config, repo } = openAiContentEngine(pack);
    (config.ai as { openaiBudgetUsd: number | null }).openaiBudgetUsd = 1;
    repo.recordedSpendUsd.mockResolvedValue(1);
    const err = await content.generateOne('p1', { writeDrafts: true }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(402);
    expect(String((err as Error).message)).toMatch(/AI_OPENAI_BUDGET_USD/);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('scheduleClaudeAutoDraft', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('schedules when only OpenAI has a key', () => {
    process.env.AI_CLAUDE_AUTO_DRAFT = 'true';
    delete process.env.ANTHROPIC_API_KEY;
    process.env.AI_CLAUDE_ENABLED = 'false';
    process.env.OPENAI_API_KEY = 'sk-test';
    const queue = { enabled: true, addJob: vi.fn(async () => undefined) };
    expect(scheduleClaudeAutoDraft(queue, 'p1')).toBe(true);
    expect(queue.addJob).toHaveBeenCalledOnce();
  });

  it('does not schedule when no provider has a key', () => {
    process.env.AI_CLAUDE_AUTO_DRAFT = 'true';
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const queue = { enabled: true, addJob: vi.fn(async () => undefined) };
    expect(scheduleClaudeAutoDraft(queue, 'p1')).toBe(false);
  });
});

describe('the existing validators on OpenAI output', () => {
  it('flags invented certifications, safety claims, materials and ages in an OpenAI content pack', async () => {
    const invented: ContentPack = {
      ...pack,
      description: 'BIS certified and completely non-toxic plastic rings, suitable for ages 5 and up.',
      safety: ['Non-toxic paint, ISI marked'],
    };
    const { content, repo } = openAiContentEngine(invented);
    const result = await content.generateOne('p1', { writeDrafts: true });
    const kinds = Object.values(result.issues).flat().map((i) => i.kind);
    expect(kinds).toEqual(expect.arrayContaining(['certification', 'safety_claim', 'material', 'age']));
    // Drafts still only go to the review queue; nothing is applied to the product.
    expect(repo.insertDrafts).toHaveBeenCalledOnce();
    expect(Object.keys(repo).some((k) => /update|apply|publish/i.test(k))).toBe(false);
  });

  it('marks claims in OpenAI gallery alt text for a person to check', () => {
    const output = parseGalleryMessage(
      plain({
        images: [
          { image_id: 'img1', alt_text: 'Wooden rainbow stacking rings, BIS certified and non-toxic', decorative: false, view: 'main', confidence: 'high', issues: [], note_for_reviewer: '' },
          { image_id: 'img2', alt_text: 'Seven coloured wooden rings stacked on a round base', decorative: false, view: 'detail', confidence: 'high', issues: [], note_for_reviewer: '' },
        ],
      }),
    );
    const check = checkGallery(output, { productName: 'Rainbow Stacking Rings', imageIds: ['img1', 'img2'] });
    const byId = new Map(check.images.map((i) => [i.imageId ?? (i as { id?: string }).id, i]));
    const claimed = [...byId.values()].find((i) => JSON.stringify(i).includes('BIS'))!;
    expect(JSON.stringify(claimed)).toContain('check_claim');
    expect(isHighConfidence({ confidence: 'high', issues: [], warnings: (claimed as { warnings?: string[] }).warnings ?? [] }, 'draft')).toBe(false);
  });

  it('flags ages and certifications in OpenAI single-image alt text', () => {
    const checked = parseAltTextAnswer(
      plain({ images: [{ index: 0, alt: 'Rainbow stacking rings for ages 3 and up, BIS certified', role: 'main', matches_product: true, confidence: 'high', issue: null }] }),
      { productName: 'Rainbow Stacking Rings', brand: 'Matosia Play', category: 'Baby Toys', images: [{ index: 0, assetId: 'a1' }] },
    );
    expect(checked[0]!.flags).toContain('unsupported_claim');
  });
});

describe('the existing parsers on plain JSON (no thinking blocks)', () => {
  it('reads an OpenAI content pack', () => {
    expect(parseContentPack(plain(pack)).seo_title).toBe(pack.seo_title);
  });

  it('treats an OpenAI refusal and a truncated answer like Claude ones', () => {
    expect(() => parseContentPack(plain(pack, 'refusal'))).toThrow(/declined/);
    expect(() => parseContentPack(plain(pack, 'max_tokens'))).toThrow(/cut off/);
    expect(() => parseGalleryMessage(plain({ images: [] }, 'refusal'))).toThrow();
  });

  it('reads gallery and single-image alt text', () => {
    const g = parseGalleryMessage(plain({ images: [{ image_id: 'img1', alt_text: 'Seven wooden rings on a base', decorative: false, view: 'main', confidence: 'high', issues: [], note_for_reviewer: '' }] }));
    expect(g.images[0]!.alt_text).toBe('Seven wooden rings on a base');
    const a = parseAltTextAnswer(
      plain({ images: [{ index: 0, alt: 'Seven coloured wooden rings stacked on a round base', role: 'main', matches_product: true, confidence: 'high', issue: null }] }),
      { productName: 'Rainbow Stacking Rings', brand: null, category: null, images: [{ index: 0, assetId: 'a1' }] },
    );
    expect(a[0]!.flags).toEqual([]);
  });

  it('reads the json_object fallback even when the model wraps it in a code fence', () => {
    const fenced = asMessageLike({ text: '```json\n' + JSON.stringify({ images: [] }) + '\n```', stop: 'end' });
    expect(parseGalleryMessage(fenced).images).toEqual([]);
  });
});
