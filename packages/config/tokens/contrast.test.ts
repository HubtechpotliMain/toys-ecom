import { describe, expect, it } from 'vitest';
import { joy, trust, spark } from './brand-colors';
import { surfaces } from './brand-surfaces';
import { primary } from './colors';

function luminance(hex: string): number {
  const n = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb.map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('color contrast (WCAG AA)', () => {
  it('dark ink on Khilona Yellow (spark-500) meets AA for primary CTA', () => {
    expect(contrastRatio(surfaces.light.ink, spark[500])).toBeGreaterThanOrEqual(4.5);
  });

  it('joy button text on joy-700 meets AA', () => {
    expect(contrastRatio('#FFFFFF', joy[700])).toBeGreaterThanOrEqual(4.5);
  });

  it('body text on cream cloud surface meets AA', () => {
    expect(contrastRatio(surfaces.light.ink, surfaces.light.cloud)).toBeGreaterThanOrEqual(4.5);
  });

  it('muted text meets AA on every light surface it is used on', () => {
    for (const bg of [surfaces.light.cloud, surfaces.light.mist, surfaces.light.snow]) {
      expect(contrastRatio(surfaces.light.inkMuted, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('trust-600 on cloud meets AA for large text', () => {
    expect(contrastRatio(trust[600], surfaces.light.cloud)).toBeGreaterThanOrEqual(3);
  });

  it('legacy primary scale still passes joy-700', () => {
    expect(contrastRatio('#FFFFFF', primary[700])).toBeGreaterThanOrEqual(4.5);
  });
});
