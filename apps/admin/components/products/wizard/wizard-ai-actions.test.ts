import { describe, expect, it } from 'vitest';
import { AI_ACTIONS_BY_STEP, REVIEWABLE_AI_ACTIONS } from './wizard-config';

describe('wizard AI actions', () => {
  it('offers only actions whose output is reviewed before it is saved', () => {
    const offered = Object.values(AI_ACTIONS_BY_STEP).flatMap((a) => a ?? []).map((a) => a.id);
    expect(offered.length).toBeGreaterThan(0);
    for (const id of offered) expect(REVIEWABLE_AI_ACTIONS.has(id)).toBe(true);
  });

  it('no longer offers the live-writing content job', () => {
    const offered = Object.values(AI_ACTIONS_BY_STEP).flatMap((a) => a ?? []).map((a) => a.id);
    for (const id of ['generate_complete', 'description', 'highlights', 'faqs', 'specs', 'suggest_attributes', 'improve_title']) {
      expect(offered).not.toContain(id);
    }
  });
});
