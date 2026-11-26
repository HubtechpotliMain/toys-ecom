/**
 * @vitest-environment jsdom
 *
 * Bulk AI SEO → Image alt text: choose products + plan dialog, review page
 * (approve, edit-then-approve, approve high-confidence page, filters,
 * needs-manual), and the wizard regression (the alt action never rewrites
 * the product's image rows).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const altGalleryApi = {
  catalogue: vi.fn(),
  plan: vi.fn(),
  start: vi.fn(),
  runs: vi.fn(),
  cancelRun: vi.fn(),
  generateProduct: vi.fn(),
  review: vi.fn(),
  approve: vi.fn(),
  approveMany: vi.fn(),
  approveProduct: vi.fn(),
  reject: vi.fn(),
  quality: vi.fn(),
  qualityCsv: vi.fn(),
  spend: vi.fn(),
};
vi.mock('@/lib/api/alt-gallery', () => ({ altGalleryApi }));
vi.mock('@/lib/api', () => ({ aiApi: { seoCatalog: vi.fn(async () => ({ data: { facets: { categories: [{ id: 'c1', name: 'Vehicles', count: 3 }], brands: [] } } })) } }));
vi.mock('@/lib/api/transfer', () => ({ saveBlob: vi.fn() }));
vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const { AltChooseProducts } = await import('./alt-choose-products');
const { AltReview } = await import('./alt-review');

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
  await flush();
}
const flush = async () => {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
};
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush();
};
const byText = (text: string | RegExp, selector = 'button') =>
  [...document.querySelectorAll(selector)].find((b) => (typeof text === 'string' ? b.textContent?.includes(text) : text.test(b.textContent ?? '')));
async function type(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await flush();
}
async function choose(el: HTMLSelectElement, value: string) {
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await flush();
}

const item = (n: number, over: Record<string, unknown> = {}) => ({
  productId: `p${n}`, name: `Toy ${n}`, slug: `toy-${n}`, status: 'published', thumbnailUrl: null, images: 4, missing: 2, weak: 1,
  altStatus: 'missing', pendingDrafts: 0, needsManual: 0, lastRunAt: null, ...over,
});
const plan = {
  mode: 'only_missing_or_weak', model: 'claude-opus-5-5', effort: 'medium', promptVersion: 'alt_gallery.v1', promptSource: 'builtin', enabled: true,
  eligible: [{ productId: 'p1', name: 'Toy 1', images: 3, estimatedUsd: 0.05 }],
  skipped: [{ productId: 'p2', name: 'Toy 2', reason: 'draft_waiting' }],
  skipCounts: { draft_waiting: 1 },
  totals: { products: 1, images: 3, estimatedUsd: 0.05, jobs: 1 },
  budget: { capUsd: 80, spentUsd: 2, remainingUsd: 78 },
  fitsBudget: true,
  note: '',
};
const image = (n: number, over: Record<string, unknown> = {}) => ({
  draftId: `d${n}`, status: 'draft', kind: 'asset', targetId: `a${n}`, position: n, imageUrl: `https://m/${n}.jpg`, thumbUrl: `https://m/${n}-320.jpg`,
  currentAlt: n === 1 ? 'IMG_2045.jpg' : null, newAlt: `Red monster truck photo ${n} showing something new`, decorative: false, view: 'main',
  confidence: 'high', issues: [], warnings: [], note: '', usageCount: n === 2 ? 3 : 1, needsManualReason: null, highConfidence: true, createdAt: '', ...over,
});
const reviewPage = (images = [image(1), image(2)]) => ({
  page: 1, pageSize: 25, totalProducts: 1,
  totals: { drafts: images.filter((i) => i.status === 'draft').length, needsManual: images.filter((i) => i.status === 'needs_manual').length, highConfidence: 2, withIssues: 0 },
  pageHighConfidenceDraftIds: images.filter((i) => i.highConfidence).map((i) => i.draftId),
  products: [{ productId: 'p1', name: 'Monster Truck', slug: 'monster-truck', images }],
});

beforeEach(() => {
  Object.values(altGalleryApi).forEach((f) => f.mockReset());
  altGalleryApi.runs.mockResolvedValue([]);
  altGalleryApi.catalogue.mockResolvedValue({ total: 2, page: 1, pageSize: 25, counts: { missing: 2, weak: 0, good: 0 }, items: [item(1), item(2)] });
  altGalleryApi.plan.mockResolvedValue(plan);
  altGalleryApi.start.mockResolvedValue({ runId: 'r1', firstJobId: 'j1', products: 1, jobs: 1, estimatedUsd: 0.05 });
  altGalleryApi.review.mockResolvedValue(reviewPage());
  altGalleryApi.approve.mockResolvedValue({});
  altGalleryApi.approveMany.mockResolvedValue({ approved: 2, approvedIds: ['d1', 'd2'], skipped: [] });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  vi.restoreAllMocks();
});

describe('choose products & generate', () => {
  it('opens a dry-run plan with eligible / skipped counts and cost, and only starts on confirm', async () => {
    await mount(<AltChooseProducts onOpenReview={() => undefined} />);
    expect(host.textContent).toContain('Toy 1');
    await click(host.querySelector('input[aria-label="Select Toy 1"]'));
    await click(byText('Generate alt text'));
    expect(altGalleryApi.plan).toHaveBeenCalledWith({ productIds: ['p1'], mode: 'only_missing_or_weak' });
    const summary = document.querySelector('[data-testid="alt-plan-summary"]')!;
    expect(summary.textContent).toMatch(/1 products, 3 photos/);
    expect(summary.textContent).toContain('$0.05');
    expect(summary.textContent).toMatch(/1 — drafts are waiting for review/);
    expect(altGalleryApi.start).not.toHaveBeenCalled();
    await click(byText('Start (1 products)'));
    expect(altGalleryApi.start).toHaveBeenCalledWith({ productIds: ['p1'], mode: 'only_missing_or_weak' });
  });

  it('"select all matching" sends the filter, not a list, and the mode switch re-plans', async () => {
    await mount(<AltChooseProducts onOpenReview={() => undefined} />);
    await choose(host.querySelector('select[aria-label="Alt status"]') as HTMLSelectElement, 'missing');
    expect(altGalleryApi.catalogue).toHaveBeenLastCalledWith(expect.objectContaining({ altStatus: 'missing', status: 'published', page: 1 }));
    await click(byText(/Select all 2 matching/));
    await click(byText('Generate alt text'));
    expect(altGalleryApi.plan).toHaveBeenLastCalledWith({ filters: expect.objectContaining({ altStatus: 'missing', status: 'published' }), mode: 'only_missing_or_weak' });
    await click([...document.querySelectorAll('input[name="alt-mode"]')][1]);
    expect(altGalleryApi.plan).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'all' }));
  });

  it('will not start a run the budget cannot cover', async () => {
    altGalleryApi.plan.mockResolvedValue({ ...plan, fitsBudget: false });
    await mount(<AltChooseProducts onOpenReview={() => undefined} />);
    await click(host.querySelector('input[aria-label="Select Toy 1"]'));
    await click(byText('Generate alt text'));
    expect(document.body.textContent).toMatch(/would go over the alt-text budget/);
    expect((byText('Start (1 products)') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('review & approve', () => {
  it('shows each photo with the current alt struck through, the new alt, badges and "Used in N products"', async () => {
    await mount(<AltReview />);
    expect(host.textContent).toContain('Nothing goes live until you approve it');
    expect(host.querySelector('s')?.textContent).toBe('IMG_2045.jpg');
    expect((host.querySelector('#alt-d1') as HTMLTextAreaElement).value).toBe('Red monster truck photo 1 showing something new');
    expect(host.textContent).toContain('Used in 3 products');
    expect(host.textContent).toContain('high confidence');
  });

  it('approves the drafted text as it is', async () => {
    await mount(<AltReview />);
    await click(host.querySelector('button[aria-label="Approve alt text for photo 1"]'));
    expect(altGalleryApi.approve).toHaveBeenCalledWith('d1', { alt: undefined, decorative: false });
    expect(host.textContent).toContain('live on the website');
  });

  it('approves an edited text (editing is the approval of the edit)', async () => {
    await mount(<AltReview />);
    await type(host.querySelector('#alt-d2') as HTMLTextAreaElement, 'Side view of the red monster truck with its big tyres');
    const btn = host.querySelector('button[aria-label="Approve alt text for photo 2"]')!;
    expect(btn.textContent).toContain('Approve edit');
    await click(btn);
    expect(altGalleryApi.approve).toHaveBeenCalledWith('d2', { alt: 'Side view of the red monster truck with its big tyres', decorative: false });
  });

  it('approves all high-confidence drafts on the page in one call', async () => {
    await mount(<AltReview />);
    await click(byText(/Approve all high-confidence drafts on this page \(2\)/));
    expect(altGalleryApi.approveMany).toHaveBeenCalledWith(['d1', 'd2'], true);
  });

  it('passes the filters to the server', async () => {
    await mount(<AltReview />);
    await choose(host.querySelector('select[aria-label="Confidence"]') as HTMLSelectElement, 'low');
    expect(altGalleryApi.review).toHaveBeenLastCalledWith(expect.objectContaining({ confidence: 'low', page: 1 }));
    await click([...host.querySelectorAll('label')].find((l) => l.textContent?.includes('Needs a person'))!.querySelector('input'));
    expect(altGalleryApi.review).toHaveBeenLastCalledWith(expect.objectContaining({ needsManual: true }));
  });

  it('a "needs a person" photo cannot be approved until someone types the text', async () => {
    altGalleryApi.review.mockResolvedValue(reviewPage([image(1, { status: 'needs_manual', newAlt: '', needsManualReason: 'image_too_small', highConfidence: false })]));
    await mount(<AltReview />);
    const btn = host.querySelector('button[aria-label="Approve alt text for photo 1"]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(host.textContent).toContain('Needs a person: image_too_small');
    await type(host.querySelector('#alt-d1') as HTMLTextAreaElement, 'Close-up of the truck tyre tread and the friction gear');
    expect(btn.disabled).toBe(false);
  });

  it('J then A approves the focused product', async () => {
    altGalleryApi.approveProduct.mockResolvedValue({ approved: 2, approvedIds: ['d1', 'd2'], skipped: [] });
    await mount(<AltReview />);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    });
    await flush();
    expect(altGalleryApi.approveProduct).toHaveBeenCalledWith('p1');
  });
});

describe('wizard alt action (regression)', () => {
  it('drafts the whole gallery through the engine and never calls setImages', () => {
    const src = readFileSync(path.join(__dirname, '..', 'products', 'wizard', 'EnterpriseProductWizard.tsx'), 'utf8');
    const start = src.indexOf("if (actionId === 'alt_text') {");
    const end = src.indexOf("} else if (actionId === 'seo'", start);
    expect(start).toBeGreaterThan(0);
    const block = src.slice(start, end);
    expect(block).toContain('wizardAlt.generate(productId)');
    expect(block).not.toContain('setImages');
    expect(block).not.toContain('imageProductAlt');
  });

  it('useWizardAltText calls the per-product engine endpoint', async () => {
    const { useWizardAltText } = await import('../products/wizard/WizardAltDrafts');
    altGalleryApi.generateProduct.mockResolvedValue({ productId: 'p1', name: 'x', status: 'drafted', drafted: 2, needsManual: 0, costUsd: 0.04, drafts: [] });
    let api: ReturnType<typeof useWizardAltText> | null = null;
    function Probe() {
      api = useWizardAltText();
      return null;
    }
    await mount(<Probe />);
    await act(async () => {
      await api!.generate('p1');
    });
    expect(altGalleryApi.generateProduct).toHaveBeenCalledWith('p1', { mode: 'all' });
  });
});
