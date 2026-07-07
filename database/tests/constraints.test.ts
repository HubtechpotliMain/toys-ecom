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
});
