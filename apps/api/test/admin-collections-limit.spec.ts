import { describe, expect, it } from 'vitest';
import { clampLimit } from '../src/common/utils/clamp-limit';
import { normalizeStringArray } from '@repo/utils';

/**
 * Regression: product wizard called GET /admin/collections?limit=200 while
 * PaginationQueryDto enforced @Max(100) → HTTP 400. Admin collections now
 * use clampLimit(..., 200) like admin categories (raw query, soft cap).
 */
describe('admin collections list limit contract', () => {
  const ADMIN_COLLECTIONS_LIST_MAX = 200;

  it('accepts the wizard request of limit=200', () => {
    expect(clampLimit('200', 50, ADMIN_COLLECTIONS_LIST_MAX)).toBe(200);
    expect(clampLimit(200, 50, ADMIN_COLLECTIONS_LIST_MAX)).toBe(200);
  });

  it('still caps absurd limits (no unbounded OFFSET)', () => {
    expect(clampLimit('100000', 50, ADMIN_COLLECTIONS_LIST_MAX)).toBe(200);
  });

  it('defaults when limit is missing', () => {
    expect(clampLimit(undefined, 50, ADMIN_COLLECTIONS_LIST_MAX)).toBe(50);
  });
});

describe('product view string-array boundary', () => {
  it('normalizes legacy keyword JSONB so .join cannot crash', () => {
    expect(normalizeStringArray({}).join(', ')).toBe('');
    expect(normalizeStringArray('rc car, stem').join(', ')).toBe('rc car, stem');
    expect(normalizeStringArray(['a', null, 'b']).join(', ')).toBe('a, b');
  });
});
