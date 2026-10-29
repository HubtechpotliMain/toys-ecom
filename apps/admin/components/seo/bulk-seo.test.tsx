/**
 * @vitest-environment jsdom
 *
 * Bulk AI SEO screens: the product inventory (filters, selection, server-side plan with skip
 * reasons) and the review queue (stale warning, edit-and-approve, reject reason).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const product = (n: number, over: Record<string, unknown> = {}) => ({
  id: `p${n}`, name: `Product ${n}`, slug: `product-${n}`, status: 'published', category: 'Diecast Toys',
  categoryId: 'c1', brand: null, metaTitle: '', metaDescription: '', titleState: 'missing',
  descriptionState: 'missing', titleLength: 0, descriptionLength: 0, lastGeneratedAt: null,
  lastApprovedAt: null, pendingDrafts: 0, generationState: 'never', generationError: null,
  updatedAt: '2026-10-01T00:00:00Z', ...over,
});

const aiApi = {
  seoCatalog: vi.fn(),
  seoCatalogIds: vi.fn(),
  seoBulkPlan: vi.fn(),
  seoBulkGenerate: vi.fn(),
  seoDrafts: vi.fn(),
  approveSeoDrafts: vi.fn(),
  approveSeoDraft: vi.fn(),
  rejectSeoDrafts: vi.fn(),
  job: vi.fn(),
};
vi.mock('@/lib/api', () => ({ aiApi }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

let root: Root | undefined;
let host: HTMLDivElement;

async function mount(node: React.ReactElement) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root!.render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 0));
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

describe('BulkSeoProducts', () => {
  const catalog = {
    items: [product(1), product(2, { titleState: 'ok', descriptionState: 'ok', titleLength: 50, descriptionLength: 120, lastGeneratedAt: '2026-08-11T00:00:00Z' })],
    total: 60, page: 1, limit: 25, totalPages: 3,
    facets: {
      categories: [{ id: 'c1', name: 'Diecast Toys', count: 34 }],
      brands: [{ id: 'b1', name: 'LEGO', count: 4 }],
      generating: 0,
      summary: { total: 60, missing: 1, neverGenerated: 40, draftPending: 5 },
    },
  };

  it('lists products with SEO state and sends server-side filters, not product ids', async () => {
    aiApi.seoCatalog.mockResolvedValue({ data: catalog });
    const { BulkSeoProducts } = await import('./bulk-seo-products');
    await mount(<BulkSeoProducts onOpenReview={() => undefined} />);

    expect(host.textContent).toContain('Product 1');
    expect(host.textContent).toContain('Never');
    expect(host.textContent).toContain('60 product(s) match');
    expect(host.textContent).toContain('Diecast Toys (34)');

    const category = host.querySelector('select[aria-label="Category"]') as HTMLSelectElement;
    await act(async () => {
      category.value = 'c1';
      category.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
    });
    const lastCall = aiApi.seoCatalog.mock.calls.at(-1)![0] as Record<string, unknown>;
    expect(lastCall).toMatchObject({ categoryId: 'c1', page: 1, limit: 25 });
  });

  it('"select all matching" asks the server for every id, not just the visible page', async () => {
    aiApi.seoCatalog.mockResolvedValue({ data: catalog });
    aiApi.seoCatalogIds.mockResolvedValue({ data: { ids: Array.from({ length: 60 }, (_, i) => `p${i}`), truncated: false, cap: 1000 } });
    const { BulkSeoProducts } = await import('./bulk-seo-products');
    await mount(<BulkSeoProducts onOpenReview={() => undefined} />);

    await click(host.querySelector('input[aria-label="Select all on this page"]'));
    expect(host.textContent).toContain('Select all 60 matching products');
    await click([...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Select all 60 matching')));
    expect(aiApi.seoCatalogIds).toHaveBeenCalled();
    expect(host.textContent).toContain('60 selected');
  });

  it('shows the server plan with skip reasons before anything is queued, then queues only after confirm', async () => {
    aiApi.seoCatalog.mockResolvedValue({ data: catalog });
    aiApi.seoBulkPlan.mockResolvedValue({
      data: {
        mode: 'only_missing', requested: 2, eligible: ['p1'],
        skipped: [{ id: 'p2', name: 'Product 2', reason: 'already_has_seo', message: 'Already has a meta title and description' }],
      },
    });
    aiApi.seoBulkGenerate.mockResolvedValue({ data: { queued: 1, jobIds: ['job-1'], eligible: ['p1'], skipped: [] } });
    aiApi.job.mockResolvedValue({ data: { status: 'completed', processedItems: 1, failedItems: 0 } });
    const { BulkSeoProducts } = await import('./bulk-seo-products');
    await mount(<BulkSeoProducts onOpenReview={() => undefined} />);

    await click(host.querySelector('input[aria-label="Select all on this page"]'));
    await click([...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Generate AI SEO')));

    expect(aiApi.seoBulkPlan).toHaveBeenCalledWith(['p1', 'p2'], 'only_missing');
    expect(aiApi.seoBulkGenerate).not.toHaveBeenCalled(); // nothing queued yet
    const dialog = host.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('1 of 2 selected product(s)');
    expect(dialog.textContent).toContain('Already has a meta title and description');

    await click([...dialog.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Generate for 1')));
    expect(aiApi.seoBulkGenerate).toHaveBeenCalledWith(['p1', 'p2'], 'only_missing');
  });
});

describe('AI status badges', () => {
  const facets = (generating: number, draftPending = 0) => ({
    categories: [], brands: [], generating,
    summary: { total: 4, missing: 0, neverGenerated: 1, draftPending },
  });
  const page = (items: unknown[], generating = 0) => ({
    items, total: items.length, page: 1, limit: 25, totalPages: 1, facets: facets(generating),
  });

  it('shows what is happening to every product, with a spinner while the AI works', async () => {
    aiApi.seoCatalog.mockResolvedValue({
      data: page(
        [
          product(1, { name: 'Running one', generationState: 'generating' }),
          product(2, { name: 'Ready one', generationState: 'draft_ready', pendingDrafts: 2 }),
          product(3, { name: 'Broken one', generationState: 'failed', generationError: 'openai: 401 Incorrect API key' }),
          product(4, { name: 'Live one', generationState: 'approved', lastApprovedAt: '2026-10-28T00:00:00Z' }),
          product(5, { name: 'Fresh one', generationState: 'never' }),
        ],
        1,
      ),
    });
    const { BulkSeoProducts } = await import('./bulk-seo-products');
    await mount(<BulkSeoProducts onOpenReview={() => undefined} />);

    const badge = (state: string) => host.querySelector(`[data-state="${state}"]`);
    expect(badge('generating')?.textContent).toContain('Generating…');
    expect(badge('generating')?.querySelector('.animate-spin')).toBeTruthy();
    expect(badge('draft_ready')?.textContent).toContain('Draft ready');
    expect(badge('draft_ready')?.textContent).toContain('2');
    expect(badge('failed')?.textContent).toContain('Failed');
    expect(host.textContent).toContain('openai: 401 Incorrect API key');
    expect(badge('approved')?.textContent).toContain('Approved · live');
    expect(badge('never')?.textContent).toContain('Not generated');
    // team-wide banner, based on the server's count (so it survives a refresh)
    expect(host.textContent).toContain('1 product(s) are being written by the AI right now');
  });

  it('flips "Generating" to "Draft ready" by itself, without a manual refresh', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    aiApi.seoCatalog
      .mockResolvedValueOnce({ data: page([product(1, { generationState: 'generating' })], 1) }) // facets
      .mockResolvedValueOnce({ data: page([product(1, { generationState: 'generating' })], 1) }) // list
      .mockResolvedValue({ data: page([product(1, { generationState: 'draft_ready', pendingDrafts: 2 })], 0) });
    const { BulkSeoProducts } = await import('./bulk-seo-products');
    await mount(<BulkSeoProducts onOpenReview={() => undefined} />);
    expect(host.querySelector('[data-state="generating"]')).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5200);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    vi.useRealTimers();

    expect(host.querySelector('[data-state="generating"]')).toBeNull();
    expect(host.querySelector('[data-state="draft_ready"]')?.textContent).toContain('Draft ready');
  });

  it('clicking "Draft ready" opens the review tab', async () => {
    aiApi.seoCatalog.mockResolvedValue({ data: page([product(1, { generationState: 'draft_ready', pendingDrafts: 1 })]) });
    const onOpenReview = vi.fn();
    const { BulkSeoProducts } = await import('./bulk-seo-products');
    await mount(<BulkSeoProducts onOpenReview={onOpenReview} />);
    await click(host.querySelector('[data-state="draft_ready"]')?.closest('button'));
    expect(onOpenReview).toHaveBeenCalled();
  });
});

describe('BulkSeoProducts failures', () => {
  it('tells the operator WHY products failed instead of only counting them', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    aiApi.seoCatalog.mockResolvedValue({
      data: { items: [product(1)], total: 1, page: 1, limit: 25, totalPages: 1 },
    });
    aiApi.seoBulkPlan.mockResolvedValue({ data: { mode: 'only_missing', requested: 1, eligible: ['p1'], skipped: [] } });
    aiApi.seoBulkGenerate.mockResolvedValue({ data: { queued: 1, jobIds: ['job-1'], eligible: ['p1'], skipped: [] } });
    aiApi.job.mockResolvedValue({
      data: {
        status: 'failed', processedItems: 0, failedItems: 1,
        result: { outputs: [{ key: 'p1', ok: false, error: 'openai: 401 Incorrect API key provided' }] },
      },
    });
    const { BulkSeoProducts } = await import('./bulk-seo-products');
    await mount(<BulkSeoProducts onOpenReview={() => undefined} />);

    await click(host.querySelector('input[aria-label="Select all on this page"]'));
    await click([...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Generate AI SEO')));
    await click([...host.querySelectorAll('[role=dialog] button')].find((b) => b.textContent?.startsWith('Generate for 1')));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3500);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    vi.useRealTimers();

    expect(host.textContent).toContain('Done: 0 product(s) have new AI drafts, 1 failed');
    const alert = host.querySelector('[role=alert]');
    expect(alert?.textContent).toContain('Why products failed');
    expect(alert?.textContent).toContain('1×');
    expect(alert?.textContent).toContain('openai: 401 Incorrect API key provided');
  });
});

describe('BulkSeoReview', () => {
  const field = (id: string, proposed: string, current: string | null) => ({
    id, proposed, current, model: 'gpt-6.1-terra', createdAt: '2026-10-28T00:00:00Z',
  });
  const drafts = {
    items: [
      {
        productId: 'p1', productName: 'Product 1', productSlug: 'product-1', productStatus: 'published',
        productChangedAfterDraft: true,
        title: field('dt1', 'A fresh proposed meta title for the toy', 'Old live title'),
        description: field('dd1', 'A fresh proposed meta description that explains the toy for Indian parents clearly.', null),
      },
    ],
    total: 1, page: 1, limit: 25, totalPages: 1,
  };
  const button = (label: string, nth = 0) =>
    [...host.querySelectorAll('button')].filter((b) => b.textContent === label)[nth];

  it('shows ONE row per product with its title and description side by side, plus a stale warning', async () => {
    aiApi.seoDrafts.mockResolvedValue({ data: drafts });
    const { BulkSeoReview } = await import('./bulk-seo-review');
    await mount(<BulkSeoReview />);
    expect(host.querySelectorAll('a[href="/products/p1"]')).toHaveLength(1);
    expect(host.textContent).toContain('1 product(s) waiting for review');
    expect(host.textContent).toContain('Meta title');
    expect(host.textContent).toContain('Meta description');
    expect(host.textContent).toContain('Old live title');
    expect(host.textContent).toContain('A fresh proposed meta title for the toy');
    expect(host.textContent).toContain('Product was edited after this draft was generated');
    expect(host.textContent).toContain('This is where AI drafts are approved');
  });

  it('"Approve selected" sends both drafts of the selected product together, after confirmation', async () => {
    aiApi.seoDrafts.mockResolvedValue({ data: drafts });
    aiApi.approveSeoDrafts.mockResolvedValue({ data: { action: 'approve', requested: 2, succeeded: 2, failed: [] } });
    const { BulkSeoReview } = await import('./bulk-seo-review');
    await mount(<BulkSeoReview />);
    await click(host.querySelector('input[aria-label="Select Product 1"]'));
    await click([...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Approve selected')));
    expect(window.confirm).toHaveBeenCalled();
    expect(aiApi.approveSeoDrafts).toHaveBeenCalledWith(['dt1', 'dd1']);
  });

  it('edit-and-approve sends the reviewer text for that one field', async () => {
    aiApi.seoDrafts.mockResolvedValue({ data: drafts });
    aiApi.approveSeoDraft.mockResolvedValue({ data: { id: 'dt1', status: 'approved' } });
    const { BulkSeoReview } = await import('./bulk-seo-review');
    await mount(<BulkSeoReview />);

    await click(button('Edit', 0));
    const ta = host.querySelector('textarea') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(ta, 'Edited title by reviewer');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click([...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Save')));
    expect(aiApi.approveSeoDraft).toHaveBeenCalledWith('dt1', 'Edited title by reviewer');
  });

  it('reject asks for a reason and sends it; declining the prompt rejects nothing', async () => {
    aiApi.seoDrafts.mockResolvedValue({ data: drafts });
    aiApi.rejectSeoDrafts.mockResolvedValue({ data: { action: 'reject', requested: 1, succeeded: 1, failed: [] } });
    const { BulkSeoReview } = await import('./bulk-seo-review');
    await mount(<BulkSeoReview />);

    const prompt = vi.spyOn(window, 'prompt');
    prompt.mockReturnValueOnce(null);
    await click(button('Reject', 0));
    expect(aiApi.rejectSeoDrafts).not.toHaveBeenCalled();

    prompt.mockReturnValueOnce('Too generic');
    await click(button('Reject', 0));
    expect(aiApi.rejectSeoDrafts).toHaveBeenCalledWith(['dt1'], 'Too generic');
  });
});
