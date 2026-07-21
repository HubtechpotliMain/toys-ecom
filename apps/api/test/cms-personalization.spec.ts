import { describe, expect, it } from 'vitest';
import { PersonalizationEngineService } from '../src/modules/cms/engines/personalization-engine.service';
import type { CmsPageBlock } from '../src/modules/cms/cms.constants';

describe('CMS Personalization (14.4)', () => {
  const engine = new PersonalizationEngineService();

  const blocks: CmsPageBlock[] = [
    {
      id: '1',
      componentKey: 'hero_banner',
      props: { title: 'All' },
      sortOrder: 0,
      visibility: { desktop: true, tablet: true, mobile: true },
    },
    {
      id: '2',
      componentKey: 'rich_text',
      props: { html: '<p>VIP</p>' },
      sortOrder: 1,
      visibility: { desktop: true, tablet: true, mobile: true, segmentSlugs: ['vip'] },
    },
    {
      id: '3',
      componentKey: 'newsletter',
      props: {},
      sortOrder: 2,
      visibility: { desktop: true, tablet: true, mobile: false },
    },
  ];

  it('shows everyone blocks without segment filter', () => {
    const result = engine.filterBlocks(blocks, {});
    expect(result.map((b) => b.id)).toEqual(['1', '3']);
  });

  it('includes segment-targeted blocks for matching visitors', () => {
    const result = engine.filterBlocks(blocks, { segmentSlugs: ['vip'] });
    expect(result.map((b) => b.id)).toEqual(['1', '2', '3']);
  });

  it('hides mobile-hidden blocks on mobile', () => {
    const result = engine.filterBlocks(blocks, { device: 'mobile' });
    expect(result.map((b) => b.id)).toEqual(['1']);
  });
});
