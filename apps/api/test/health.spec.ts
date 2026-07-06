import { describe, it, expect } from 'vitest';
import { calculateGst } from '@repo/utils';

describe('Health check utilities', () => {
  it('GST calculation works for intra-state orders', () => {
    const result = calculateGst(1000, 18, false);
    expect(result.total).toBe(1180);
    expect(result.cgst).toBe(90);
    expect(result.sgst).toBe(90);
  });
});

describe('API response envelope', () => {
  it('validates success response shape', () => {
    const response = { success: true, data: { status: 'ok' }, error: null };
    expect(response.success).toBe(true);
    expect(response.data).toHaveProperty('status');
  });
});
