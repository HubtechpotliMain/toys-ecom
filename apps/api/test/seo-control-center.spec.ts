import { describe, expect, it } from 'vitest';
import {
  buildSeoFindings,
  type SeoCheckInputs,
} from '../src/modules/seo/engines/seo-control-center.service';

const clean: SeoCheckInputs = {
  publishedProducts: 100,
  noTitle: 0, noDescription: 0, titleTooLong: 0, titleTooShort: 0, descTooLong: 0, descTooShort: 0,
  thinContent: 0, stubText: 0, duplicateTitleGroups: 0, duplicateDescriptionGroups: 0,
  imagesChecked: 10, imagesEmptyAlt: 0, duplicateAltGroups: 0,
  samples: {},
  ai: { enabled: true, liveProviders: ['gemini'], success30d: 5, error30d: 0, quotaErrors30d: 0, freeTierQuotaErrors30d: 0, quotaErrors24h: 0, lastQuotaErrorAt: null, tokens30d: 0, cost30d: 0, topErrors: [] },
  jobs: { stuckPending: 0, failed: 0, pending: 0 },
};

describe('buildSeoFindings', () => {
  it('reports nothing for a clean catalogue', () => {
    expect(buildSeoFindings(clean)).toEqual([]);
  });

  it('ranks critical before warning and by count, with database verification', () => {
    const f = buildSeoFindings({
      ...clean, noTitle: 2, thinContent: 9, duplicateTitleGroups: 3,
      samples: { noTitle: [{ name: 'A', slug: 'a' }] },
    });
    expect(f.map((x) => x.id)).toEqual(['missing-meta-title', 'thin-product-description', 'duplicate-meta-title']);
    expect(f[0]).toMatchObject({ severity: 'critical', count: 2, verification: 'database' });
    expect(f[0]!.samples[0]!.slug).toBe('a');
    expect(f.every((x) => x.evidence && x.action && x.link)).toBe(true);
  });

  it('flags kill switch, missing provider, quota errors and stuck jobs', () => {
    expect(buildSeoFindings({ ...clean, ai: { ...clean.ai, enabled: false } }).map((x) => x.id)).toEqual(['ai-disabled']);
    expect(buildSeoFindings({ ...clean, ai: { ...clean.ai, liveProviders: [] } })[0]!.id).toBe('ai-no-provider');
    const ids = buildSeoFindings({
      ...clean, ai: { ...clean.ai, error30d: 10, quotaErrors30d: 8 }, jobs: { stuckPending: 4, failed: 0, pending: 4 },
    }).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['ai-quota-errors', 'jobs-stuck-pending']));
  });
});

describe('buildSeoFindings: catalogue facts', () => {
  const facts = {
    noAge: 0, placeholderBrand: 0, noIdentifier: 0, fewImages: 0,
    galleryImages: 400, galleryImagesEmptyAlt: 0,
    categories: 15, categoriesNoDescription: 0, categoriesNoMetaDescription: 0,
  };

  it('stays silent when every fact is present', () => {
    expect(buildSeoFindings({ ...clean, facts })).toEqual([]);
  });

  it('reports each gap with the measured counts', () => {
    const f = buildSeoFindings({
      ...clean,
      facts: { ...facts, noAge: 19, placeholderBrand: 36, noIdentifier: 100, galleryImagesEmptyAlt: 400, categoriesNoDescription: 2 },
    });
    const byId = Object.fromEntries(f.map((x) => [x.id, x]));
    expect(byId['product-age-missing']).toMatchObject({ severity: 'warning', category: 'facts', count: 19 });
    expect(byId['product-brand-placeholder']!.count).toBe(36);
    // Missing identifiers are a fact to collect, never something to generate.
    expect(byId['product-identifier-missing']).toMatchObject({ severity: 'info', count: 100 });
    expect(byId['product-identifier-missing']!.action).toMatch(/never invent/i);
    expect(byId['gallery-alt-missing']!.evidence).toContain('400 of 400');
    expect(byId['category-description-missing']!.evidence).toContain('2 of 15');
  });

  it('skips a figure whose query could not run instead of reporting zero or failing', () => {
    const f = buildSeoFindings({
      ...clean,
      facts: { ...facts, noAge: null, galleryImages: null, galleryImagesEmptyAlt: null, categories: null, categoriesNoDescription: null },
    });
    expect(f).toEqual([]);
  });
});
