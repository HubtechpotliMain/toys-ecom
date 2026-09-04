import { describe, expect, it } from 'vitest';
import { clampLimit, clampPage } from '../src/common/utils/clamp-limit';

/**
 * The global ValidationPipe cannot bound a primitive `@Query('limit')` — there
 * is no DTO metadata to whitelist, so PaginationQueryDto's `@Max(100)` never
 * applied to those routes. Several `@Public()` endpoints passed the raw value
 * straight into `.limit()`, which made
 * `GET /v1/reviews/featured?limit=100000000` an unauthenticated full-table sort
 * across a two-way join.
 */

describe('clampLimit', () => {
  it('caps an absurd limit at the maximum', () => {
    expect(clampLimit('100000000', 6, 24)).toBe(24);
    expect(clampLimit(Number.MAX_SAFE_INTEGER, 20, 50)).toBe(50);
  });

  it('passes a reasonable limit through untouched', () => {
    expect(clampLimit('12', 20, 50)).toBe(12);
    expect(clampLimit(8, 8, 24)).toBe(8);
  });

  it('falls back to the default for anything unparseable', () => {
    // Must not become 0 or NaN — an empty page is a worse answer than a default one.
    expect(clampLimit(undefined, 20)).toBe(20);
    expect(clampLimit('', 20)).toBe(20);
    expect(clampLimit('abc', 20)).toBe(20);
    expect(clampLimit(null, 6, 24)).toBe(6);
    expect(clampLimit(Number.NaN, 6)).toBe(6);
    expect(clampLimit(Infinity, 6, 24)).toBe(6);
  });

  it('rejects zero and negatives rather than producing an empty or invalid page', () => {
    expect(clampLimit('0', 20)).toBe(20);
    expect(clampLimit('-5', 20)).toBe(20);
  });

  it('floors fractional input', () => {
    expect(clampLimit('7.9', 20, 50)).toBe(7);
  });
});

describe('clampPage', () => {
  it('caps deep offsets', () => {
    // ?page=100000&limit=100 was OFFSET 9,999,900 — ten million rows
    // materialised and discarded, sorted first when no ordering index applies.
    expect(clampPage('100000')).toBe(1000);
  });

  it('passes normal pages through', () => {
    expect(clampPage('3')).toBe(3);
    expect(clampPage(1)).toBe(1);
  });

  it('never returns a negative or zero page', () => {
    // A negative page produced a negative OFFSET, which Postgres rejects outright.
    expect(clampPage('-1')).toBe(1);
    expect(clampPage('0')).toBe(1);
    expect(clampPage(undefined)).toBe(1);
    expect(clampPage('abc')).toBe(1);
  });
});
