// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CollectionLayout } from './CollectionLayout';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Locks in the fix for the blank region at the top of every collection page.
 *
 * /collections/best-sellers opened on a "Featured on this platform" heading,
 * four dashed aspect-square boxes, "Featured products arriving on this platform
 * soon.", and a second pair of dashed boxes standing in for a filter toolbar —
 * all rendered unconditionally, on a page that had thirteen real products
 * sitting below them. They were placeholders for merchandising work that never
 * shipped, so the reserved space never filled.
 *
 * The rule these assert: a region with nothing to put in it renders nothing.
 */

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render(ui: React.ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(ui);
  });
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
});

const CONTENT = {
  slug: 'best-sellers',
  title: 'Best Sellers',
  description: 'Best Sellers curated collection',
};

describe('CollectionLayout', () => {
  it('renders no featured or toolbar region when none is supplied', () => {
    const el = render(
      <CollectionLayout content={CONTENT}>
        <div data-testid="grid">products</div>
      </CollectionLayout>,
    );

    expect(el.querySelector('[data-collection-slot="featured"]')).toBeNull();
    expect(el.querySelector('[data-collection-slot="toolbar"]')).toBeNull();
    expect(el.textContent).not.toContain('Featured on this platform');
    expect(el.textContent).not.toContain('arriving on this platform soon');
    // No dashed placeholder boxes anywhere.
    expect(el.querySelectorAll('.border-dashed')).toHaveLength(0);
    expect(el.querySelector('[data-testid="grid"]')).not.toBeNull();
  });

  it('renders the featured and toolbar regions only when given content', () => {
    const el = render(
      <CollectionLayout
        content={CONTENT}
        featured={<div data-testid="featured">picks</div>}
        toolbar={<div data-testid="toolbar">sort</div>}
      >
        <div>products</div>
      </CollectionLayout>,
    );

    expect(el.querySelector('[data-collection-slot="featured"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="featured"]')).not.toBeNull();
    expect(el.querySelector('[data-collection-slot="toolbar"]')).not.toBeNull();
  });

  it('shows a headline saving only when one was computed from real products', () => {
    const withBanner = render(
      <CollectionLayout content={CONTENT} maxDiscountPercent={45}>
        <div />
      </CollectionLayout>,
    );
    expect(withBanner.textContent).toContain('Save up to 45% today');

    act(() => root?.unmount());
    container?.remove();

    const withoutBanner = render(
      <CollectionLayout content={CONTENT} maxDiscountPercent={null}>
        <div />
      </CollectionLayout>,
    );
    expect(withoutBanner.textContent).not.toContain('Save up to');
  });
});
