// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { CategoryEditorialGrid } from './CategoryEditorialGrid';
import type { HomepageCategoryItem } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const make = (n: number, over: Partial<HomepageCategoryItem> = {}): HomepageCategoryItem => ({
  id: `id-${n}`,
  name: `Category ${n}`,
  slug: `category-${n}`,
  image: null,
  productCount: n * 10,
  sortOrder: n,
  ...over,
});

let root: Root | null = null;
let host: HTMLElement | null = null;

function mount(categories: HomepageCategoryItem[]): HTMLElement {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(<CategoryEditorialGrid categories={categories} />);
  });
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('CategoryEditorialGrid', () => {
  it('renders every category as a link to its slug, in the given order', () => {
    const cats = [make(1), make(2), make(3), make(4)];
    const el = mount(cats);
    const hrefs = [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(cats.map((c) => `/categories/${c.slug}`));
  });

  it('features only the first category', () => {
    const items = [...mount([make(1), make(2)]).querySelectorAll('li')];
    expect(items[0]?.className).toMatch(/itemFeatured/);
    expect(items[1]?.className).not.toMatch(/itemFeatured/);
  });

  it('makes the whole tile one link containing the image, title and arrow', () => {
    const items = [
      ...mount([make(1, { image: 'https://example.com/a.jpg' }), make(2)]).querySelectorAll('li'),
    ];
    for (const li of items) {
      const links = li.querySelectorAll('a');
      expect(links.length).toBe(1);
      expect(li.textContent).toBe(links[0]?.textContent);
    }
    expect(items[0]?.querySelector('a img')).toBeTruthy();
  });

  it('renders a dedicated desktop photo for the featured tile only', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root!.render(
        <CategoryEditorialGrid
          featuredImage="https://example.com/square.jpg"
          categories={[
            make(1, { image: 'https://example.com/a.jpg' }),
            make(2, { image: 'https://example.com/b.jpg' }),
          ]}
        />,
      );
    });
    const items = [...host.querySelectorAll('li')];
    expect(items[0]?.querySelectorAll('img').length).toBe(2);
    expect(items[1]?.querySelectorAll('img').length).toBe(1);
  });

  it('shows real counts and hides missing or zero counts', () => {
    const text = mount([make(1, { productCount: 34 }), make(2, { productCount: 0 })]).textContent;
    expect(text).toContain('34 Products');
    expect(text).not.toMatch(/\b0 Products?\b/);
  });
});
