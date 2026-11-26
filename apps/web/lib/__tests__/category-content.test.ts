import { describe, expect, it } from 'vitest';
import { CATEGORY_CONTENT, categoryContentFor, guideWordCount } from '../seo/category-content';

describe('category buying guides', () => {
  const entries = Object.entries(CATEGORY_CONTENT);

  it('covers the largest categories', () => {
    for (const slug of ['remote-control-rc', 'diecast', 'action-figure', 'plush-soft-toys', 'baby-toddler']) {
      expect(categoryContentFor(slug)).not.toBeNull();
    }
    expect(categoryContentFor('REMOTE-CONTROL-RC')).not.toBeNull();
    expect(categoryContentFor('unknown')).toBeNull();
  });

  it.each(entries)('%s: guide is 150–300 words with 4–6 FAQs', (_slug, content) => {
    const words = guideWordCount(content);
    expect(words).toBeGreaterThanOrEqual(150);
    expect(words).toBeLessThanOrEqual(300);
    expect(content.faqs.length).toBeGreaterThanOrEqual(4);
    expect(content.faqs.length).toBeLessThanOrEqual(6);
  });

  it('every guide is unique', () => {
    const bodies = entries.map(([, c]) => c.sections.map((s) => s.body).join(' '));
    expect(new Set(bodies).size).toBe(bodies.length);
  });

  it('makes no claim the catalogue cannot back', () => {
    const all = JSON.stringify(CATEGORY_CONTENT);
    // No certification claims, no unstocked brands, no delivery-time promise.
    expect(all).not.toMatch(/\bBIS\b|\bISI\b|certified/i);
    expect(all).not.toMatch(/LEGO|Hot Wheels|Mattel|Hasbro|Funskool|Fisher-Price|Skillmatics/);
    expect(all).not.toMatch(/\b\d+\s*(-|–|to)\s*\d+\s*(business |working )?days? delivery|deliver(ed|y) (with)?in \d/i);
    // Store facts match the published policy.
    expect(all).toContain('₹300');
    expect(all).toContain('₹49');
    expect(all).toContain('₹10');
    expect(all).toContain('7 days');
  });
});
