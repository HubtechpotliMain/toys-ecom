import { describe, expect, it } from 'vitest';
import { lookupPincode } from '@repo/utils';

describe('checkout pincode', () => {
  it('resolves known metro pincode', () => {
    const result = lookupPincode('400001');
    expect(result?.city).toBe('Mumbai');
    expect(result?.state).toBe('Maharashtra');
  });

  it('returns null for invalid pin', () => {
    expect(lookupPincode('12')).toBeNull();
  });
});

describe('checkout idempotency', () => {
  it('generates uuid format', () => {
    const key = crypto.randomUUID();
    expect(key).toMatch(/^[0-9a-f-]{36}$/i);
  });
});
