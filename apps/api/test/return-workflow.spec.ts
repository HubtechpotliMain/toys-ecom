import { describe, expect, it } from 'vitest';
import { canTransitionReturn, RETURN_TRANSITIONS } from '../src/modules/returns/return-workflow';

describe('return workflow', () => {
  it('allows requested → approved', () => {
    expect(canTransitionReturn('requested', 'approved')).toBe(true);
  });

  it('blocks requested → refunded', () => {
    expect(canTransitionReturn('requested', 'refunded')).toBe(false);
  });

  it('requires received before QC', () => {
    expect(canTransitionReturn('received', 'qc_passed')).toBe(true);
    expect(canTransitionReturn('approved', 'qc_passed')).toBe(false);
  });

  it('allows qc_passed → refunded', () => {
    expect(canTransitionReturn('qc_passed', 'refunded')).toBe(true);
  });

  it('supports exchange_pending path', () => {
    expect(RETURN_TRANSITIONS.qc_passed).toContain('exchange_pending');
    expect(canTransitionReturn('exchange_pending', 'refunded')).toBe(true);
  });
});
