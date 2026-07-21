import { describe, expect, it } from 'vitest';
import { WEB_VITAL_BUDGETS, vitalStatus } from './performance-budgets';

describe('Phase 17.3 — Web vitals budgets', () => {
  it('defines Google-aligned budgets', () => {
    expect(WEB_VITAL_BUDGETS.LCP).toBeLessThanOrEqual(2500);
    expect(WEB_VITAL_BUDGETS.CLS).toBeLessThanOrEqual(0.1);
    expect(WEB_VITAL_BUDGETS.INP).toBeLessThanOrEqual(200);
  });

  it('classifies vital status', () => {
    expect(vitalStatus('LCP', 2000)).toBe('good');
    expect(vitalStatus('LCP', 4000)).toBe('poor');
    expect(vitalStatus('CLS', 0.05)).toBe('good');
  });
});

import { IMAGE_BLUR_DATA_URL, IMAGE_SIZE_PRESETS } from './image-utils';

describe('Phase 17.3 — image utils', () => {
  it('exports blur placeholder and size presets', () => {
    expect(IMAGE_BLUR_DATA_URL).toContain('data:image');
    expect(IMAGE_SIZE_PRESETS.productCard).toBeTruthy();
  });
});
