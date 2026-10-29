/**
 * @vitest-environment jsdom
 *
 * The panel must show evidence, action, severity and how a finding was verified,
 * and must say plainly which data sources are not connected.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const overview = {
  generatedAt: '2026-10-29T06:00:00.000Z',
  scope: 'Stored catalogue data. Not a crawl and not evidence of indexing.',
  publishedProducts: 453,
  findings: [
    {
      id: 'missing-meta-title',
      severity: 'critical',
      category: 'metadata',
      title: 'Published products without a meta title',
      count: 1,
      evidence: '1 of 453 published products',
      action: 'Generate or write a meta title, then approve it.',
      link: '/products',
      verification: 'database',
      samples: [{ id: 'abc', name: 'Luxury Diecast Car', slug: 'luxury-diecast-car' }],
    },
  ],
  ai: {
    enabled: true,
    providers: {
      openai: { configured: false, model: 'gpt-4o-mini' },
      gemini: { configured: true, fastModel: 'gemini-3.5-flash', smartModel: 'gemini-3.6-flash' },
    },
    last30Days: { success: 76, errors: 431, totalTokens: 76588, estimatedCostUsd: 0.0165, byModel: [] },
  },
  jobs: { stuckPending: 4, failed: 20, pending: 4 },
  sources: { searchConsole: { status: 'not_connected', note: 'No credentials configured.' } },
};

vi.mock('@/lib/api', () => ({
  seoApi: { getControlCenter: vi.fn(async () => ({ data: overview })) },
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

describe('ControlCenterPanel', () => {
  it('renders findings with evidence, action, product link and unconnected sources', async () => {
    const { ControlCenterPanel } = await import('./control-center-panel');
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root!.render(
        <QueryClientProvider client={qc}>
          <ControlCenterPanel />
        </QueryClientProvider>,
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const text = host.textContent ?? '';
    expect(text).toContain('Published products without a meta title');
    expect(text).toContain('1 of 453 published products');
    expect(text).toContain('Generate or write a meta title');
    expect(text).toContain('not crawled');
    expect(text).toContain('not connected');
    expect(text).toContain('4 stuck');
    expect(host.querySelector('a[href="/products/abc"]')?.textContent).toBe('Luxury Diecast Car');
  });
});
