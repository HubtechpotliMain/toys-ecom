import { describe, expect, it } from 'vitest';
import { diffObjects } from '../src/modules/audit/entity-change.service';
import { leaderboardTypes, productRelationTypes } from '@repo/types';

describe('diffObjects', () => {
  it('detects changed fields', () => {
    const diff = diffObjects({ name: 'A', price: '10' }, { name: 'B', price: '10' });
    expect(diff).toEqual({ name: { old: 'A', new: 'B' } });
  });

  it('returns empty when identical', () => {
    expect(diffObjects({ a: 1 }, { a: 1 })).toEqual({});
  });
});

describe('plm intelligence types', () => {
  it('includes leaderboard types', () => {
    expect(leaderboardTypes).toContain('top_selling');
    expect(leaderboardTypes).toContain('missing_seo');
  });

  it('includes relationship types', () => {
    expect(productRelationTypes).toContain('upsell');
    expect(productRelationTypes).toContain('accessories');
  });
});
