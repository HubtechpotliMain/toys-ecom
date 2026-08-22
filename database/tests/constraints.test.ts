import { describe, expect, it } from 'vitest';
import { isCheckViolation, isForeignKeyViolation, isUniqueViolation } from '../src/lib/errors';

describe('database error helpers', () => {
  it('detects unique violation', () => {
    expect(isUniqueViolation({ code: '23505' })).toBe(true);
    expect(isUniqueViolation({ code: '23503' })).toBe(false);
  });

  it('detects foreign key violation', () => {
    expect(isForeignKeyViolation({ code: '23503' })).toBe(true);
  });

  it('detects check violation', () => {
    expect(isCheckViolation({ code: '23514' })).toBe(true);
  });

  // drizzle-orm 0.44+ wraps the raw driver error in a DrizzleQueryError and
  // moves it to `error.cause` instead of exposing `.code` directly. These
  // guard against that shape silently breaking constraint detection.
  it('detects unique violation wrapped in DrizzleQueryError-style cause', () => {
    expect(isUniqueViolation({ message: 'query failed', cause: { code: '23505' } })).toBe(true);
  });

  it('detects foreign key violation wrapped in DrizzleQueryError-style cause', () => {
    expect(isForeignKeyViolation({ message: 'query failed', cause: { code: '23503' } })).toBe(true);
  });

  it('detects check violation wrapped in DrizzleQueryError-style cause', () => {
    expect(isCheckViolation({ message: 'query failed', cause: { code: '23514' } })).toBe(true);
  });

  it('does not false-positive on unrelated errors', () => {
    expect(isUniqueViolation(new Error('boom'))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation({ cause: { code: '99999' } })).toBe(false);
  });
});
