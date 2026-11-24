import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAltTexts, isCleanAlt, parseAltDraft, type AltTextFacts, type AltTextOutput } from '../src/modules/ai/claude/alt-text.task';
import { decideAutoDraft } from '../src/modules/ai/claude/claude-automation.service';
import { AUTO_DRAFT_DELAY_MS, CLAUDE_AUTO_DRAFT_JOB, scheduleClaudeAutoDraft } from '../src/common/claude-auto-draft';

const facts: AltTextFacts = {
  productName: 'Racing Gear Car Toy',
  brand: null,
  category: 'Remote Control',
  images: [
    { index: 1, assetId: 'a1' },
    { index: 2, assetId: 'a2' },
    { index: 3, assetId: 'a3' },
  ],
};

const entry = (over: Partial<AltTextOutput['images'][number]>): AltTextOutput['images'][number] => ({
  index: 1,
  alt: 'Red racing car toy with transparent gear housing, front view',
  role: 'main',
  matches_product: true,
  confidence: 'high',
  issue: null,
  ...over,
});

describe('checkAltTexts', () => {
  it('passes a clear, specific description untouched', () => {
    const [a] = checkAltTexts({ images: [entry({ alt: '  Red racing car toy with transparent gear housing, front view. ' })] }, facts);
    expect(a).toMatchObject({ alt: 'Red racing car toy with transparent gear housing, front view', flags: [] });
  });

  it('flags text that only repeats the product name, is too short, or opens with "image of"', () => {
    const out = checkAltTexts(
      {
        images: [
          entry({ index: 1, alt: 'Racing gear car toy' }),
          entry({ index: 2, alt: 'Toy car' }),
          entry({ index: 3, alt: 'Image of a red racing car toy in its retail box' }),
        ],
      },
      facts,
    );
    expect(out[0]!.flags).toEqual(expect.arrayContaining(['same_as_name', 'too_short']));
    expect(out[1]!.flags).toContain('too_short');
    expect(out[2]!.flags).toEqual(['banned_opening']);
  });

  it('flags the same text on two photos of one product', () => {
    const out = checkAltTexts({ images: [entry({ index: 1 }), entry({ index: 2 })] }, facts);
    expect(out[0]!.flags).toEqual([]);
    expect(out[1]!.flags).toEqual(['duplicate_in_product']);
  });

  it('flags claims nobody can see in a photo: age, size, safety, sales language', () => {
    const claims = [
      'Red racing car toy for kids aged 3+ years shown from the side',
      'Red racing car toy, 25 cm long, shown on a white background',
      'Non-toxic red racing car toy shown from the front on white',
      'Best red racing car toy shown from the front on a white surface',
    ];
    for (const alt of claims) {
      expect(checkAltTexts({ images: [entry({ alt })] }, facts)[0]!.flags, alt).toContain('unsupported_claim');
    }
  });

  it('flags a photo that does not show the product, low confidence and image problems', () => {
    const [a] = checkAltTexts(
      { images: [entry({ alt: 'Blurry close-up of a cardboard box corner with a barcode', matches_product: false, confidence: 'low', issue: 'blurry' })] },
      facts,
    );
    expect(a!.flags).toEqual(['does_not_match_product', 'low_confidence', 'image_issue']);
  });

  it('drops entries for photos that were never sent and repeated indexes', () => {
    const out = checkAltTexts({ images: [entry({ index: 9 }), entry({ index: 2 }), entry({ index: 2, alt: 'A second answer for the same photo, to be ignored' })] }, facts);
    expect(out.map((o) => o.index)).toEqual([2]);
  });

  it('only calls a draft clean when it is unflagged, matching and high confidence', () => {
    const base = { alt: 'x', productId: 'p', role: 'main' as const, issue: null };
    expect(isCleanAlt({ ...base, confidence: 'high', matchesProduct: true, flags: [] })).toBe(true);
    expect(isCleanAlt({ ...base, confidence: 'medium', matchesProduct: true, flags: [] })).toBe(false);
    expect(isCleanAlt({ ...base, confidence: 'high', matchesProduct: true, flags: ['too_long'] })).toBe(false);
    expect(parseAltDraft('not json')).toBeNull();
    expect(parseAltDraft(JSON.stringify({ alt: 'ok', productId: 'p' }))?.flags).toEqual([]);
  });
});

describe('decideAutoDraft', () => {
  const ready = {
    enabled: true,
    draftedToday: 0,
    dailyLimit: 25,
    exists: true,
    hasName: true,
    hasCategory: true,
    imageCount: 2,
    descriptionChars: 40,
    existingDrafts: 0,
  };

  it('drafts a new product that has the basics and a thin description', () => {
    expect(decideAutoDraft(ready).draft).toBe(true);
  });

  it('never drafts when switched off, already drafted, or already written by a person', () => {
    expect(decideAutoDraft({ ...ready, enabled: false }).draft).toBe(false);
    expect(decideAutoDraft({ ...ready, existingDrafts: 1 }).draft).toBe(false);
    expect(decideAutoDraft({ ...ready, descriptionChars: 300 }).draft).toBe(false);
  });

  it('waits until the product has a name, a category and an image', () => {
    expect(decideAutoDraft({ ...ready, hasCategory: false }).reason).toMatch(/category/);
    expect(decideAutoDraft({ ...ready, imageCount: 0 }).reason).toMatch(/image/);
  });

  it('stops at the daily limit', () => {
    expect(decideAutoDraft({ ...ready, draftedToday: 25 })).toEqual({ draft: false, reason: 'daily limit of 25 reached' });
  });
});

describe('scheduleClaudeAutoDraft', () => {
  afterEach(() => vi.unstubAllEnvs());
  const queue = () => ({ enabled: true, addJob: vi.fn().mockResolvedValue({}) });

  it('does nothing unless the flag, the key and Claude are all on', () => {
    const q = queue();
    expect(scheduleClaudeAutoDraft(q, 'p1')).toBe(false);
    vi.stubEnv('AI_CLAUDE_AUTO_DRAFT', 'true');
    expect(scheduleClaudeAutoDraft(q, 'p1')).toBe(false);
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    vi.stubEnv('AI_CLAUDE_ENABLED', 'true');
    expect(scheduleClaudeAutoDraft(undefined, 'p1')).toBe(false);
    expect(scheduleClaudeAutoDraft(q, undefined)).toBe(false);
    expect(q.addJob).not.toHaveBeenCalled();
  });

  it('enqueues one delayed job per product, keyed by the product id', () => {
    vi.stubEnv('AI_CLAUDE_AUTO_DRAFT', 'true');
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    vi.stubEnv('AI_CLAUDE_ENABLED', 'true');
    const q = queue();
    expect(scheduleClaudeAutoDraft(q, 'p1')).toBe(true);
    expect(q.addJob).toHaveBeenCalledWith('seo', CLAUDE_AUTO_DRAFT_JOB, { productId: 'p1' }, expect.objectContaining({ delay: AUTO_DRAFT_DELAY_MS, jobId: 'claude-auto-draft-p1' }));
  });

  it('never throws when the queue rejects', async () => {
    vi.stubEnv('AI_CLAUDE_AUTO_DRAFT', 'true');
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    vi.stubEnv('AI_CLAUDE_ENABLED', 'true');
    const q = { enabled: true, addJob: vi.fn().mockRejectedValue(new Error('redis down')) };
    expect(() => scheduleClaudeAutoDraft(q, 'p1')).not.toThrow();
    await Promise.resolve();
  });
});

describe('target search phrases from the Keywords tab', () => {
  it('keeps short clean phrases, primary first, without duplicates or symbols', async () => {
    const { splitTargetPhrases } = await import('../src/modules/ai/claude/claude.repository');
    const out = splitTargetPhrases([
      { keyword: 'Action figure', is_primary: true },
      { keyword: 'action figure', is_primary: false },
      { keyword: 'action toys <script>', is_primary: false },
      { keyword: 'ab', is_primary: false },
      { keyword: 'anime figures for kids', is_primary: 't' },
      { keyword: 'third primary', is_primary: true },
    ]);
    expect(out.primary).toEqual(['Action figure', 'anime figures for kids']);
    expect(out.others).toEqual(['action toys script', 'third primary']);
    expect(splitTargetPhrases([])).toEqual({ primary: [], others: [] });
  });
});
