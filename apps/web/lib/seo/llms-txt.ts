import { AGE_BANDS, PRICE_BANDS } from '@/lib/navigation';

/**
 * Body of /llms.txt (llmstxt.org format). Optional and low priority: Google
 * ignores it. Lists only pages that exist and are indexable (sitemap, 26 Nov
 * 2026) and only facts stated on the site's own policy pages.
 */
const CATEGORIES = [
  ['Remote Control (RC) Toys', '/categories/remote-control-rc'],
  ['Diecast Cars & Vehicles', '/categories/diecast'],
  ['Action Figures', '/categories/action-figure'],
  ['Plush & Soft Toys', '/categories/plush-soft-toys'],
  ['Musical Toys', '/categories/musical-toy'],
  ['Educational & Learning Toys', '/categories/educational-learning'],
  ['STEM Toys', '/categories/stem-toys'],
  ['Building & Construction', '/categories/building-construction'],
  ['Role & Pretend Play', '/categories/role-pretend-play'],
  ['Fashion Dolls', '/categories/fashion-dolls'],
  ['Baby & Toddler Toys', '/categories/baby-toddler'],
  ['Outdoor & Sports Toys', '/categories/outdoor-sports'],
  ['Arts & Crafts', '/categories/arts-crafts'],
  ['Collectibles', '/categories/collectibles'],
] as const;

export function buildLlmsTxt(site: string): string {
  const link = (label: string, path: string) => `- [${label}](${site}${path})`;
  return [
    '# Khilona Junction',
    '',
    '> Khilona Junction ("The Station of Your Happiness") is an Indian online toy store based in New Delhi that ships across India. Prices are in Indian rupees (INR).',
    '',
    'Shopping facts, as stated on the policy pages linked below: most products can be returned within 7 days of delivery if unused and in original packaging; cash on delivery is offered at checkout where available. Check each product page for live price, stock and delivery estimate.',
    '',
    '## Categories',
    ...CATEGORIES.map(([label, path]) => link(label, path)),
    '',
    '## Shop by age',
    ...AGE_BANDS.map((a) => link(`Toys for ${a.label}`, a.href)),
    '',
    '## Shop by budget',
    ...PRICE_BANDS.map((p) => link(`Toys ${p.label}`, p.href)),
    '',
    '## Gifts',
    link('Birthday gifts for kids', '/explore/occasion/birthday-gifts'),
    link('Return gifts', '/explore/occasion/return-gifts'),
    link('Toy buying guides (blog)', '/blog'),
    '',
    '## Policies and contact',
    link('Shipping policy', '/policies/shipping-policy'),
    link('Refund policy', '/policies/refund-policy'),
    link('Returns', '/returns'),
    link('Cancellation policy', '/policies/cancellation-policy'),
    link('Privacy policy', '/policies/privacy-policy'),
    link('Terms and conditions', '/policies/terms-and-conditions'),
    link('About us', '/about'),
    link('Contact', '/contact'),
    link('FAQ', '/faq'),
    '',
  ].join('\n');
}
