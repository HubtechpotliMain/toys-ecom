import { describe, expect, it } from 'vitest';
import {
  alertWorthy,
  buildHealthIssues,
  diffHealth,
  healthScore,
  observePage,
  type HealthObservations,
  type PageObservation,
} from '../src/modules/seo/health/seo-health.rules';
import { robotsBlocksEverything } from '../src/modules/seo/health/seo-health.service';
import { SCORE_TOTAL, scoreProduct, summarise, type ProductSeoFacts } from '../src/modules/seo/quality/product-seo-score';
import { isLikelyBot } from '../src/common/utils/is-likely-bot';

const okPage = (over: Partial<PageObservation> = {}): PageObservation => ({
  url: 'https://www.example.com/products/a',
  kind: 'product',
  status: 200,
  ms: 300,
  title: 'A toy',
  description: 'A good toy for children.',
  canonical: 'https://www.example.com/products/a',
  robots: 'index, follow',
  h1Count: 1,
  jsonLdBlocks: 2,
  jsonLdInvalid: 0,
  hasProductSchema: true,
  ...over,
});

const healthy = (over: Partial<HealthObservations> = {}): HealthObservations => ({
  site: 'https://www.example.com',
  pages: [okPage()],
  robots: { status: 200, hash: 'abc', disallowsAll: false, hasSitemap: true },
  sitemap: { status: 200, children: 7, productUrls: 749 },
  feed: { status: 200, items: 749 },
  publishedProducts: 749,
  findings: [],
  ai: { stuckJobs: 0, failedJobs: 0, claudeSpendUsd: 1, claudeBudgetUsd: 90 },
  ...over,
});

describe('SEO health rules', () => {
  it('reports nothing and scores 100 for a healthy site', () => {
    const issues = buildHealthIssues(healthy());
    expect(issues).toEqual([]);
    expect(healthScore(issues)).toBe(100);
  });

  it('treats noindex on a catalogue page and a blocking robots.txt as critical', () => {
    const issues = buildHealthIssues(
      healthy({
        pages: [okPage({ robots: 'noindex, follow' })],
        robots: { status: 200, hash: 'x', disallowsAll: true, hasSitemap: true },
      }),
    );
    expect(issues.filter((i) => i.severity === 'critical').map((i) => i.id).sort()).toEqual(['page-noindex', 'robots-blocks-all']);
  });

  it('groups the same fault on several pages into one issue with samples', () => {
    const issues = buildHealthIssues(
      healthy({
        pages: [1, 2, 3].map((n) => okPage({ url: `https://www.example.com/products/${n}`, canonical: null })),
      }),
    );
    const issue = issues.find((i) => i.id === 'page-canonical-missing');
    expect(issue?.count).toBe(3);
    expect(issue?.samples).toHaveLength(3);
    // One kind of problem costs one penalty, however many pages show it.
    expect(healthScore(issues)).toBe(92);
  });

  it('flags a sitemap or feed that has drifted from the catalogue, but not a small difference', () => {
    const drift = buildHealthIssues(healthy({ sitemap: { status: 200, children: 7, productUrls: 100 }, feed: { status: 200, items: 0 } }));
    expect(drift.find((i) => i.id === 'sitemap-count-mismatch')?.severity).toBe('high');
    expect(drift.find((i) => i.id === 'feed-count-mismatch')?.severity).toBe('critical');
    const close = buildHealthIssues(healthy({ sitemap: { status: 200, children: 7, productUrls: 747 } }));
    expect(close).toEqual([]);
  });

  it('does not invent a mismatch when a count is unknown', () => {
    expect(buildHealthIssues(healthy({ publishedProducts: null, sitemap: { status: 200, children: 7, productUrls: null } }))).toEqual([]);
  });

  it('warns as Claude spend nears the ceiling', () => {
    const issues = buildHealthIssues(healthy({ ai: { stuckJobs: 2, failedJobs: 0, claudeSpendUsd: 75, claudeBudgetUsd: 90 } }));
    expect(issues.map((i) => i.id).sort()).toEqual(['ai-budget-near-limit', 'ai-jobs-stuck']);
  });

  it('alerts only on new critical or high issues, never on standing catalogue gaps', () => {
    const yesterday = buildHealthIssues(healthy({ findings: [{ id: 'product-age-missing', severity: 'warning', title: 'No age', count: 191, action: 'Enter ages' }] }));
    const today = buildHealthIssues(
      healthy({
        pages: [okPage({ status: 503 })],
        findings: [
          { id: 'product-age-missing', severity: 'warning', title: 'No age', count: 230, action: 'Enter ages' },
          { id: 'product-meta-missing', severity: 'critical', title: 'No meta', count: 4, action: 'Add meta' },
        ],
      }),
    );
    const diff = diffHealth(yesterday, today);
    expect(diff.newIssues.map((i) => i.id).sort()).toEqual(['catalogue:product-meta-missing', 'page-5xx']);
    expect(diff.worsened).toEqual([{ id: 'catalogue:product-age-missing', title: 'No age', from: 191, to: 230 }]);
    expect(alertWorthy(diff).map((i) => i.id)).toEqual(['page-5xx']);
    // The first ever run has nothing to compare with, so it alerts on nothing.
    expect(alertWorthy(diffHealth(null, today))).toEqual([]);
  });

  it('reads title, canonical, robots and structured data from rendered HTML', () => {
    const html = `<html><head><title>Toy &amp; Car</title>
      <meta name="description" content="Nice toy"/>
      <meta name="robots" content="index, follow"/>
      <link rel="canonical" href="https://www.example.com/products/a"/>
      <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"ProductGroup"}]}</script>
      <script type="application/ld+json">{broken</script>
      </head><body><h1>Toy</h1></body></html>`;
    const page = observePage('https://www.example.com/products/a', 'product', 200, 120, html);
    expect(page).toMatchObject({
      title: 'Toy & Car',
      description: 'Nice toy',
      canonical: 'https://www.example.com/products/a',
      robots: 'index, follow',
      h1Count: 1,
      jsonLdBlocks: 2,
      jsonLdInvalid: 1,
      hasProductSchema: true,
    });
  });

  it('recognises a robots.txt that blocks everything for all crawlers only', () => {
    expect(robotsBlocksEverything('User-agent: *\nDisallow: /\n')).toBe(true);
    expect(robotsBlocksEverything('User-agent: *\nDisallow: /cart\nDisallow: /search\n')).toBe(false);
    expect(robotsBlocksEverything('User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n')).toBe(false);
  });
});

const complete: ProductSeoFacts = {
  id: '1',
  name: 'RC Car',
  slug: 'rc-car',
  brandName: 'Acme',
  hasCategory: true,
  hasSubcategory: true,
  hasAge: true,
  hasIdentifier: true,
  hasWeight: true,
  hasDimensions: true,
  hasManufacturer: true,
  contentSections: 2,
  imageCount: 4,
  imagesWithAlt: 4,
  descriptionChars: 420,
  shortDescriptionChars: 90,
  descriptionDuplicates: 0,
  metaTitleChars: 52,
  metaDescriptionChars: 140,
  metaTitleDuplicates: 0,
  hasPrice: true,
  hasActiveVariant: true,
};

describe('product SEO quality score', () => {
  it('sums to 100 and gives a complete product full marks', () => {
    expect(SCORE_TOTAL).toBe(100);
    expect(scoreProduct(complete)).toMatchObject({ score: 100, band: 'excellent', failed: [] });
  });

  it('names every failed check and treats a placeholder brand as no brand', () => {
    const s = scoreProduct({ ...complete, brandName: ' Generic ', hasIdentifier: false, hasAge: false, imagesWithAlt: 1 });
    expect(s.failed.map((f) => f.key)).toEqual(['brand', 'identifier', 'age', 'alt']);
    expect(s.score).toBe(100 - 6 - 3 - 7 - 8);
    expect(s.failed.find((f) => f.key === 'identifier')?.fixBy).toBe('staff-fact');
  });

  it('gives no extra credit for length beyond 300 characters and penalises a shared description', () => {
    expect(scoreProduct({ ...complete, descriptionChars: 300 }).score).toBe(scoreProduct({ ...complete, descriptionChars: 5000 }).score);
    expect(scoreProduct({ ...complete, descriptionDuplicates: 3 }).failed.map((f) => f.key)).toEqual(['unique']);
  });

  it('summarises bands and the most common gaps', () => {
    const summary = summarise([scoreProduct(complete), scoreProduct({ ...complete, hasAge: false }), scoreProduct({ ...complete, hasAge: false, imageCount: 0, imagesWithAlt: 0 })]);
    expect(summary.products).toBe(3);
    expect(summary.checks[0]).toMatchObject({ key: 'age', failing: 2 });
    expect(summary.bands.excellent).toBe(2);
  });
});

describe('isLikelyBot', () => {
  it('keeps browsers and the mobile app, drops crawlers and scripts', () => {
    expect(isLikelyBot('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36')).toBe(false);
    expect(isLikelyBot('KhilonaJunction/1.2.0 (android; build 14)')).toBe(false);
    expect(isLikelyBot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(isLikelyBot('curl/8.4.0')).toBe(true);
    expect(isLikelyBot('')).toBe(true);
    expect(isLikelyBot(undefined)).toBe(true);
  });
});
