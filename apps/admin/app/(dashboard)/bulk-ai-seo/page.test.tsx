/**
 * @vitest-environment jsdom
 *
 * The tab labels carry live counts so the team sees "something is generating" and
 * "N drafts are ready" without opening either tab or refreshing the page.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const aiApi = { seoCatalog: vi.fn(), seoCatalogIds: vi.fn(), seoDrafts: vi.fn(), job: vi.fn() };
vi.mock('@/lib/api', () => ({ aiApi }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock('@/components/page-header', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

async function mountPage() {
  const { default: Page } = await import('./page');
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root!.render(
      <QueryClientProvider client={qc}>
        <Page />
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return host;
}

describe('Bulk AI SEO tabs', () => {
  it('shows a spinner count on tab 1 and a "ready" count on tab 2', async () => {
    aiApi.seoCatalog.mockResolvedValue({
      data: {
        items: [], total: 0, page: 1, limit: 1, totalPages: 1,
        facets: { categories: [], brands: [], generating: 3, summary: { total: 9, missing: 0, neverGenerated: 2, draftPending: 7 } },
      },
    });
    const host = await mountPage();
    const tabs = [...host.querySelectorAll('[role=tab]')];
    expect(tabs[0]!.textContent).toContain('3 generating');
    expect(tabs[0]!.querySelector('.animate-spin')).toBeTruthy();
    expect(tabs[1]!.textContent).toContain('7 ready');
  });

  it('shows no badges when nothing is happening', async () => {
    aiApi.seoCatalog.mockResolvedValue({
      data: {
        items: [], total: 0, page: 1, limit: 1, totalPages: 1,
        facets: { categories: [], brands: [], generating: 0, summary: { total: 9, missing: 0, neverGenerated: 2, draftPending: 0 } },
      },
    });
    const host = await mountPage();
    const text = [...host.querySelectorAll('[role=tab]')].map((t) => t.textContent).join('|');
    expect(text).not.toContain('generating');
    expect(text).not.toContain('ready');
  });
});
