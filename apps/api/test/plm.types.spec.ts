import { describe, it, expect } from 'vitest';
import { plmSearchQuerySchema, productStatusValues, plmStepValues } from '@repo/types';

describe('PLM types', () => {
  it('parses PLM search query defaults', () => {
    const parsed = plmSearchQuerySchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
  });

  it('accepts known product status values', () => {
    expect(productStatusValues).toContain('draft');
    expect(productStatusValues).toContain('published');
    expect(productStatusValues).toContain('changes_requested');
    expect(productStatusValues).toContain('scheduled');
  });

  it('contains required wizard steps', () => {
    expect(plmStepValues).toContain('basic');
    expect(plmStepValues).toContain('approval');
  });
});

