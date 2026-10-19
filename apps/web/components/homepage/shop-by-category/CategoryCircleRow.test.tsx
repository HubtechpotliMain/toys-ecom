// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { CategoryCircleRow } from './CategoryCircleRow';
import type { HomepageCategoryItem } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const make = (n: number, over: Partial<HomepageCategoryItem> = {}): HomepageCategoryItem => ({
  id: `id-${n}`,
  name: `Category ${n}`,
  slug: `category-${n}`,
  image: `https://example.com/${n}.jpg`,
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
    root!.render(<CategoryCircleRow categories={categories} />);
  });
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('CategoryCircleRow', () => {
  it('renders one link per category, in order, to its slug', () => {
    const cats = [make(1), make(2), make(3)];
    const el = mount(cats);
    const hrefs = [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(cats.map((c) => `/categories/${c.slug}`));
  });

  it('shows the name but never a product count', () => {
    const el = mount([make(1, { name: 'Diecast Toys', productCount: 34 })]);
    expect(el.textContent).toContain('Diecast Toys');
    expect(el.textContent).not.toMatch(/Product/);
  });

  it('makes the whole item one link with a decorative photo', () => {
    const el = mount([make(1), make(2)]);
    for (const li of el.querySelectorAll('li')) {
      expect(li.querySelectorAll('a').length).toBe(1);
      expect(li.querySelector('a img')?.getAttribute('alt')).toBe('');
    }
  });
});
