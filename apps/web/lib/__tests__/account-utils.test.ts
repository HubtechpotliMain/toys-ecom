import { describe, expect, it } from 'vitest';
import { computeAccountCompletion, isWithinReturnWindow } from '../account-utils';

describe('account-utils', () => {
  it('computes account completion percentage', () => {
    expect(
      computeAccountCompletion(
        { firstName: 'A', lastName: 'B', phone: '9', avatarUrl: null },
        true,
      ),
    ).toBe(80);
    expect(computeAccountCompletion({}, false)).toBe(0);
  });

  it('checks return window eligibility', () => {
    expect(isWithinReturnWindow(3, 7)).toBe(true);
    expect(isWithinReturnWindow(10, 7)).toBe(false);
    expect(isWithinReturnWindow(null, 7)).toBe(false);
  });
});
