import { describe, expect, it } from 'vitest';
import {
  addDaysIst,
  daysBetween,
  isUsableEta,
  istToday,
  parseShiprocketEtd,
  resolveEta,
} from '../src/modules/shipping/delivery-eta';

/** Fixed "now" so every assertion is deterministic: 29 Sep 2026, 12:00 UTC. */
const NOW = new Date('2026-09-29T12:00:00Z');

describe('istToday', () => {
  it('reports the Indian calendar date regardless of server timezone', () => {
    expect(istToday(NOW)).toBe('2026-09-29');
  });

  it('is already on the next day in IST while UTC is still on the previous one', () => {
    expect(istToday(new Date('2026-09-29T19:00:00Z'))).toBe('2026-09-30');
  });
});

describe('addDaysIst', () => {
  it('adds a numeric day count', () => {
    expect(addDaysIst(3, NOW)).toBe('2026-10-02');
  });

  it('treats a STRING day count as a number', () => {
    // The production defect: Shiprocket sends estimated_delivery_days as "3",
    // and `29 + "3"` produced the 293rd day of September — 2027-06-20, which
    // the storefront rendered as "Sun, 20 Jun".
    expect(addDaysIst('3', NOW)).toBe('2026-10-02');
    expect(addDaysIst('3', NOW)).not.toBe('2027-06-20');
  });

  it('crosses month and year boundaries', () => {
    expect(addDaysIst(2, new Date('2026-12-30T12:00:00Z'))).toBe('2027-01-01');
  });

  it('rejects non-numeric and negative counts rather than defaulting to today', () => {
    expect(addDaysIst('soon', NOW)).toBeNull();
    expect(addDaysIst(Number.NaN, NOW)).toBeNull();
    expect(addDaysIst(-1, NOW)).toBeNull();
  });

  it('accepts zero for same-day delivery', () => {
    expect(addDaysIst(0, NOW)).toBe('2026-09-29');
  });
});

describe('daysBetween', () => {
  it('counts whole calendar days', () => {
    expect(daysBetween('2026-09-29', '2026-10-02')).toBe(3);
    expect(daysBetween('2026-09-29', '2026-09-29')).toBe(0);
    expect(daysBetween('2026-09-29', '2026-09-28')).toBe(-1);
  });
});

describe('parseShiprocketEtd', () => {
  it('parses the ISO date form', () => {
    expect(parseShiprocketEtd('2026-10-02')).toBe('2026-10-02');
  });

  it('parses the ISO datetime form', () => {
    expect(parseShiprocketEtd('2026-10-02 18:30:00')).toBe('2026-10-02');
  });

  it('parses the "Oct 2, 2026" form Shiprocket also emits', () => {
    expect(parseShiprocketEtd('Oct 2, 2026')).toBe('2026-10-02');
    expect(parseShiprocketEtd('October 12, 2026')).toBe('2026-10-12');
  });

  it('parses the "2 Oct 2026" form', () => {
    expect(parseShiprocketEtd('2 Oct 2026')).toBe('2026-10-02');
  });

  it('returns null rather than guessing at anything else', () => {
    expect(parseShiprocketEtd('')).toBeNull();
    expect(parseShiprocketEtd('soon')).toBeNull();
    expect(parseShiprocketEtd('02/10/2026')).toBeNull();
    expect(parseShiprocketEtd(null)).toBeNull();
    expect(parseShiprocketEtd(undefined)).toBeNull();
    expect(parseShiprocketEtd(12345)).toBeNull();
  });
});

describe('isUsableEta', () => {
  it('accepts today and near-future dates', () => {
    expect(isUsableEta('2026-09-29', NOW)).toBe(true);
    expect(isUsableEta('2026-10-05', NOW)).toBe(true);
  });

  it('rejects a past date', () => {
    expect(isUsableEta('2026-09-28', NOW)).toBe(false);
    expect(isUsableEta('2026-06-20', NOW)).toBe(false);
  });

  it('rejects an implausibly distant date', () => {
    expect(isUsableEta('2027-06-20', NOW)).toBe(false);
  });

  it('rejects malformed input', () => {
    expect(isUsableEta(null, NOW)).toBe(false);
    expect(isUsableEta('not-a-date', NOW)).toBe(false);
  });
});

describe('resolveEta', () => {
  it('prefers a valid Shiprocket ETD', () => {
    const { eta } = resolveEta({ etd: '2026-10-02', estimatedDays: '5', slaDays: 7 }, NOW);
    expect(eta).toEqual({ date: '2026-10-02', days: 3, source: 'shiprocket_etd' });
  });

  it('falls back to the day count when the ETD is unparseable, and says so', () => {
    const { eta, rejected } = resolveEta({ etd: 'soon', estimatedDays: '4' }, NOW);
    expect(eta).toEqual({ date: '2026-10-03', days: 4, source: 'shiprocket_days' });
    expect(rejected[0]).toContain('unparseable');
  });

  it('discards a PAST ETD instead of shifting it into the future', () => {
    const { eta, rejected } = resolveEta({ etd: '2026-06-20', estimatedDays: '3' }, NOW);
    expect(eta?.source).toBe('shiprocket_days');
    expect(eta?.date).toBe('2026-10-02');
    expect(rejected.some((r) => r.includes('2026-06-20'))).toBe(true);
  });

  it('falls through to the configured SLA when the provider gives nothing usable', () => {
    const { eta } = resolveEta({ etd: null, estimatedDays: null, slaDays: 5 }, NOW);
    expect(eta).toEqual({ date: '2026-10-04', days: 5, source: 'configured_sla' });
  });

  it('returns null rather than inventing a date when every candidate fails', () => {
    const { eta, rejected } = resolveEta({ etd: 'garbage', estimatedDays: 'garbage', slaDays: null }, NOW);
    expect(eta).toBeNull();
    expect(rejected.length).toBeGreaterThan(0);
  });

  it('never produces the 2027-06-20 regression from a string day count', () => {
    const { eta } = resolveEta({ estimatedDays: '3' }, NOW);
    expect(eta?.date).toBe('2026-10-02');
  });
});
