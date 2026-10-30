import { describe, expect, it } from 'vitest';
import {
  convertLength,
  convertWeight,
  draftFromGrams,
  emptyDraft,
  liveWarnings,
  normalizeDraft,
  validateDraft,
  volumetric,
} from './package-math';

const d = (over: Record<string, unknown> = {}) => ({ ...emptyDraft(), weight: '2', length: '40', width: '30', height: '20', ...over });

describe('package-math', () => {
  it('matches the API worked example: 40×30×20 cm, 2 kg, ÷5000 → 4.8 kg volumetric', () => {
    const n = normalizeDraft(d())!;
    expect(n).toEqual({ weightGrams: 2000, lengthCm: 40, widthCm: 30, heightCm: 20 });
    const v = volumetric(n, 5000, 0.5);
    expect(v).toMatchObject({ actualKg: 2, volumetricKg: 4.8, chargeableKg: 5, basis: 'volumetric', divisor: 5000 });
  });

  it('uses the divisor it is given, never a hard-coded one', () => {
    const n = normalizeDraft(d({ weight: '1' }))!;
    expect(volumetric(n, 4000, 0.5).volumetricKg).toBe(6);
  });

  it.each([
    ['blank', { weight: '' }, 'weight'],
    ['zero', { length: '0' }, 'length'],
    ['negative', { height: '-1' }, 'height'],
    ['text', { width: 'abc' }, 'width'],
    ['too heavy', { weight: '51' }, 'weight'],
    ['too long', { length: '301' }, 'length'],
  ])('flags %s', (_n, over, field) => {
    expect(validateDraft(d(over))[field as 'weight']).toBeTruthy();
    expect(normalizeDraft(d(over))).toBeNull();
  });

  it('converts grams / inches', () => {
    expect(normalizeDraft(d({ weight: '750', weightUnit: 'g', length: '10', width: '8', height: '4', dimensionUnit: 'in' }))).toEqual({
      weightGrams: 750, lengthCm: 25.4, widthCm: 20.32, heightCm: 10.16,
    });
  });

  it('keeps the physical size when the unit toggle flips', () => {
    expect(convertWeight('1.5', 'kg', 'g')).toBe('1500');
    expect(convertWeight('1500', 'g', 'kg')).toBe('1.5');
    expect(convertLength('25.4', 'cm', 'in')).toBe('10');
    expect(convertLength('10', 'in', 'cm')).toBe('25.4');
    expect(convertWeight('abc', 'kg', 'g')).toBe('abc');
  });

  it('raises the same typo warnings as the API', () => {
    expect(liveWarnings(d({ weight: '30' }), 0).map((w) => w.code)).toContain('WEIGHT_LOOKS_LIKE_GRAMS');
    expect(liveWarnings(d({ length: '3', width: '2', height: '1' }), 0).map((w) => w.code)).toContain('DIMENSIONS_LOOK_LIKE_INCHES');
    expect(liveWarnings(d({ weight: '9' }), 800).map((w) => w.code)).toContain('WEIGHT_FAR_FROM_CATALOGUE');
    expect(liveWarnings(d({ weight: '1', length: '25', width: '18', height: '12' }), 800)).toEqual([]);
  });

  it('pre-fills a saved parcel in kg', () => {
    expect(draftFromGrams({ weightGrams: 900, lengthCm: 25, widthCm: 18, heightCm: 12 })).toMatchObject({ weight: '0.9', weightUnit: 'kg', length: '25' });
  });
});
