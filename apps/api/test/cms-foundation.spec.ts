import { describe, expect, it } from 'vitest';
import { CMS_WORKFLOW_TRANSITIONS } from '../src/modules/cms/cms.constants';
import { ComponentRegistryService } from '../src/modules/cms/engines/component-registry.service';

describe('CMS Component Registry', () => {
  const registry = new ComponentRegistryService();

  it('lists foundation components', () => {
    const items = registry.list({ phase: '14.1' });
    expect(items.length).toBeGreaterThanOrEqual(6);
    expect(items.some((c) => c.key === 'rich_text')).toBe(true);
    expect(items.some((c) => c.key === 'shop_by_category')).toBe(true);
  });

  it('includes 14.2 layout and media components', () => {
    expect(registry.isValid('layout_grid')).toBe(true);
    expect(registry.isValid('layout_stack')).toBe(true);
    expect(registry.isValid('video_banner')).toBe(true);
    expect(registry.isValid('custom_html')).toBe(true);
  });

  it('includes 14.4–14.5 experience components', () => {
    expect(registry.isValid('countdown')).toBe(true);
    expect(registry.isValid('ai_recommendations')).toBe(true);
  });

  it('validates known component keys', () => {
    expect(registry.isValid('hero_banner')).toBe(true);
    expect(registry.isValid('unknown_block')).toBe(false);
  });

  it('rejects invalid blocks', () => {
    const result = registry.validateBlocks([
      { componentKey: 'rich_text' },
      { componentKey: 'not_a_component' },
    ]);
    expect(result.valid).toBe(false);
    expect(result.invalidKeys).toContain('not_a_component');
  });

  it('accepts nested layout children keys', () => {
    const result = registry.validateBlocks([
      { componentKey: 'layout_grid' },
      { componentKey: 'rich_text' },
    ]);
    expect(result.valid).toBe(true);
  });
});

describe('CMS Publishing Workflow', () => {
  it('allows draft → published', () => {
    expect(CMS_WORKFLOW_TRANSITIONS.draft).toContain('published');
  });

  it('allows published → archived', () => {
    expect(CMS_WORKFLOW_TRANSITIONS.published).toContain('archived');
  });

  it('does not allow archived → published directly', () => {
    expect(CMS_WORKFLOW_TRANSITIONS.archived).not.toContain('published');
  });
});
