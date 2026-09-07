import { describe, expect, it } from 'vitest';
import { normalizeStringArray } from './normalize-string-array';

describe('normalizeStringArray', () => {
  it('passes through clean string arrays', () => {
    expect(normalizeStringArray(['a', 'b'])).toEqual(['a', 'b']);
  });

  it('drops non-string array items', () => {
    expect(normalizeStringArray(['ok', 1, null, { x: 1 }, 'two'])).toEqual(['ok', 'two']);
  });

  it('splits legacy comma / newline strings', () => {
    expect(normalizeStringArray('cars, toys')).toEqual(['cars', 'toys']);
    expect(normalizeStringArray('cars\ntoys')).toEqual(['cars', 'toys']);
  });

  it('returns [] for null, undefined, objects, and numbers', () => {
    expect(normalizeStringArray(null)).toEqual([]);
    expect(normalizeStringArray(undefined)).toEqual([]);
    expect(normalizeStringArray({})).toEqual([]);
    expect(normalizeStringArray(12)).toEqual([]);
  });

  it('never returns a value without .join (regression for admin edit crash)', () => {
    for (const bad of [null, undefined, {}, 'a,b', 0, false, ['x']]) {
      const out = normalizeStringArray(bad);
      expect(Array.isArray(out)).toBe(true);
      expect(typeof out.join).toBe('function');
      expect(() => out.join(', ')).not.toThrow();
    }
  });
});
