import { describe, expect, it } from 'vitest';
import { AI_ACTIONS_BY_STEP, REVIEWABLE_AI_ACTIONS } from './wizard-config';
import { claudePackToForm, claudeReviewNotes, claudeSuccessMessage, mergeSuggestedSpecs, type ClaudeContentResult } from './wizard-claude-content';

const result: ClaudeContentResult = {
  model: 'claude-opus-5-5',
  costUsd: 0.12,
  pack: {
    seo_title: ' Remote Control Drift Car in Three Colours ',
    meta_description: 'A remote control drift car in steel blue, black and purple.',
    focus_keyword: 'remote control drift car',
    short_description: 'A drift car with a pistol-grip remote.',
    description: 'First paragraph.\n\nSecond paragraph.',
    key_features: [
      { title: 'Three colours', description: 'Steel blue, black\nand purple.' },
      { title: 'Pistol-grip remote', description: '' },
    ],
    faqs: [
      { question: 'Which colours | are there?', answer: 'Steel blue, black and purple.' },
      { question: 'Half a question', answer: '' },
    ],
    missing_facts: ['age_range', 'battery', 'something_new'],
  },
  issues: { description: [{ kind: 'age', snippet: '3 years', message: 'States an age ("3 years") but the product has no age range.' }] },
};

describe('Claude content in the product wizard', () => {
  it('offers the action on the steps where staff write content, and only as a reviewable action', () => {
    for (const step of ['basic', 'content', 'seo'] as const) {
      expect((AI_ACTIONS_BY_STEP[step] ?? []).map((a) => a.id)).toContain('claude_content');
    }
    expect(REVIEWABLE_AI_ACTIONS.has('claude_content')).toBe(true);
  });

  it('maps a content pack to the formats the form edits', () => {
    const form = claudePackToForm(result.pack);
    expect(form.metaTitle).toBe('Remote Control Drift Car in Three Colours');
    expect(form.description).toBe('First paragraph.\n\nSecond paragraph.');
    // One feature per line; a line break inside a feature would split it in two.
    expect(form.keyFeatures).toBe('Three colours: Steel blue, black and purple.\nPistol-grip remote');
    // "question|answer" per line: a pipe inside the text would break the split, incomplete pairs are dropped.
    expect(form.faqs).toBe('Which colours / are there?|Steel blue, black and purple.');
  });

  it('tells staff what to double-check and which facts are missing, in plain words', () => {
    const notes = claudeReviewNotes(result);
    expect(notes.warnings).toEqual(['description: States an age ("3 years") but the product has no age range.']);
    expect(notes.missingFacts).toEqual(['age range', 'battery details', 'something new']);
    const message = claudeSuccessMessage(result);
    expect(message).toContain('Nothing is saved yet');
    expect(message).toContain('Check 1 flagged statement');
    expect(message).toContain('age range, battery details');
  });

  it('says nothing about flags or gaps when there are none', () => {
    const clean = claudeSuccessMessage({ ...result, issues: {}, pack: { ...result.pack, missing_facts: [] } });
    expect(clean).not.toContain('Check');
    expect(clean).not.toContain('Facts from the box');
  });
});

describe('Claude content: every section and suggested specifications', () => {
  const pack = {
    ...result.pack,
    why_parents_love: ['Opens doors and bonnet', ' '],
    learning_benefits: ['Encourages pretend play'],
    skills: ['Pretend play', 'Hand-eye coordination'],
    safety: [],
    care: ['Wipe with a dry cloth', 'Switch off\nafter use'],
    box_contents: ['1 car'],
    specifications: [
      { name: 'Scale', value: '1:32', basis: 'product_name' },
      { name: 'Colour options', value: 'Blue, Black, White', basis: 'variants' },
      { name: 'material', value: 'Die-cast metal', basis: 'staff_notes' },
      { name: 'Empty', value: ' ', basis: 'photo' },
    ],
  };

  it('fills each Content section Claude could write and leaves the others alone', () => {
    const { sections } = claudePackToForm(pack);
    expect(sections).toEqual({
      why_parents_love: 'Opens doors and bonnet',
      learning_benefits: 'Encourages pretend play',
      skills: 'Pretend play\nHand-eye coordination',
      care: 'Wipe with a dry cloth\nSwitch off after use',
      box_contents: '1 car',
    });
    // No safety facts were given, so the safety section is not touched.
    expect(sections).not.toHaveProperty('safety');
  });

  it('adds suggested specification rows without changing or duplicating what staff entered', () => {
    const existing = [
      { key: 'Material', value: 'Zinc alloy', sortOrder: 0, group: '' },
      { key: '', value: '', sortOrder: 1 },
    ];
    const { rows, added } = mergeSuggestedSpecs(existing, pack.specifications);
    expect(added).toBe(2);
    expect(rows.map((r) => `${r.key}=${r.value}`)).toEqual(['Material=Zinc alloy', 'Scale=1:32', 'Colour options=Blue, Black, White']);
    expect(rows.map((r) => r.sortOrder)).toEqual([0, 1, 2]);
    expect(mergeSuggestedSpecs(existing, undefined).added).toBe(0);
  });

  it('says how many sections and specification rows were written and that nothing is saved', () => {
    const message = claudeSuccessMessage({ ...result, pack });
    expect(message).toContain('5 more content sections');
    expect(message).toContain('3 suggested specification rows');
  });
});
