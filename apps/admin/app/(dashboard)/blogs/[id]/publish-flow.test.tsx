/**
 * @vitest-environment jsdom
 *
 * Regression tests for the Sept 2026 publish 500.
 *
 * The sidebar PublishingControls rendered on /blogs/new with an enabled
 * Publish button (the header button was correctly gated on `!isNew`, so this
 * was the one operators actually clicked). It called publish("new"), which
 * became POST /admin/blogs/new/publish, which reached Postgres as a uuid
 * comparison against the literal 'new' and returned 500.
 *
 * A new post must now become a real draft first and be published by its real
 * id — without creating a second blog if the publish half fails and the
 * operator clicks again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const REAL_ID = 'c3d4e5f6-0000-4000-8000-000000000003';

const routeId = { current: 'new' };
const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: routeId.current }),
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => `/blogs/${routeId.current}`,
  useSearchParams: () => new URLSearchParams(),
}));

const blogsApi = {
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  publish: vi.fn(),
  unpublish: vi.fn(),
};

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/api');
  return { ...actual, blogsApi };
});

/**
 * The body editor is replaced by a plain textarea so this file can drive the
 * page's publish logic directly. Driving a real ProseMirror selection from
 * jsdom is unreliable, and the editor's own behaviour — semantic headings,
 * links, marks, round-tripping — is covered in
 * components/cms/cms-rich-text-editor.structure.test.ts and .toolbar.test.tsx.
 */
vi.mock('@/components/cms/cms-rich-text-editor', () => ({
  CmsRichTextEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (html: string) => void;
  }) => (
    <textarea
      data-testid="blog-body"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

let BlogEditorPage: React.ComponentType;

beforeEach(async () => {
  vi.clearAllMocks();
  routeId.current = 'new';
  blogsApi.create.mockResolvedValue({ data: { id: REAL_ID, isPublished: false } });
  blogsApi.update.mockResolvedValue({ data: { id: REAL_ID, isPublished: false } });
  blogsApi.publish.mockResolvedValue({ data: { id: REAL_ID, isPublished: true } });
  blogsApi.get.mockResolvedValue({ data: null });

  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
  window.matchMedia ??= ((q: string) => ({
    matches: false, media: q,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as never;

  ({ default: BlogEditorPage } = await import('./page'));
});

let container: HTMLDivElement;
let root: Root;

async function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <BlogEditorPage />
      </QueryClientProvider>,
    );
  });
  // useEditor publishes its instance on a later tick.
  await act(async () => { await Promise.resolve(); });
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

/** Flushes React work until `check` stops throwing, or gives up. */
async function waitFor(check: () => void, attempts = 50) {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      check();
      return;
    } catch (err) {
      last = err;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
    }
  }
  throw last;
}

function buttonsLabelled(text: string): HTMLButtonElement[] {
  return [...container.querySelectorAll('button')].filter(
    (b) => b.textContent?.trim() === text,
  ) as HTMLButtonElement[];
}

function setInput(id: string, value: string) {
  const el = container.querySelector<HTMLInputElement>(`#${id}`)!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Types a title (which auto-fills the slug) and body content. */
async function fillRequiredFields() {
  setInput('blog-title', '10 Best Educational Toys for Kids');
  const body = container.querySelector<HTMLTextAreaElement>('[data-testid="blog-body"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      body,
      '<h2>Why educational toys matter</h2><p>Because play teaches.</p>',
    );
    body.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Clicks the first enabled button with this label. */
async function clickEnabled(label: string) {
  const btn = buttonsLabelled(label).find((b) => !b.disabled);
  if (!btn) throw new Error(`no enabled "${label}" button`);
  await act(async () => {
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  return btn;
}

describe('publish on /blogs/new', () => {
  it('creates the draft first and publishes its real id, never the literal "new"', async () => {
    await mount();
    await fillRequiredFields();

    await clickEnabled('Publish');
    await waitFor(() => {
      if (!blogsApi.publish.mock.calls.length) throw new Error('publish not called');
    });

    // The draft is created, then published by the id the server handed back.
    expect(blogsApi.create).toHaveBeenCalledTimes(1);
    expect(blogsApi.publish).toHaveBeenCalledWith(REAL_ID);

    // This is the whole bug: "new" must never be sent as a blog id.
    for (const mock of [blogsApi.publish, blogsApi.update, blogsApi.unpublish]) {
      for (const call of mock.mock.calls) expect(call[0]).not.toBe('new');
    }

    // And the operator ends up on the real record, not stranded on /blogs/new.
    expect(replace).toHaveBeenCalledWith(`/blogs/${REAL_ID}`);
  });

  it('a retry after a failed publish reuses the draft instead of creating a second blog', async () => {
    blogsApi.publish.mockRejectedValueOnce(new Error('slug already in use'));
    await mount();
    await fillRequiredFields();

    await clickEnabled('Publish');
    await waitFor(() => {
      if (!blogsApi.publish.mock.calls.length) throw new Error('first publish not attempted');
    });
    expect(blogsApi.create).toHaveBeenCalledTimes(1);

    // Operator clicks Publish again after the error.
    await waitFor(() => {
      if (!buttonsLabelled('Publish').some((b) => !b.disabled)) throw new Error('still pending');
    });
    await clickEnabled('Publish');
    await waitFor(() => {
      if (blogsApi.publish.mock.calls.length < 2) throw new Error('second publish not attempted');
    });

    // Exactly one blog exists — the retry updated and republished the same draft.
    expect(blogsApi.create).toHaveBeenCalledTimes(1);
    expect(blogsApi.update).toHaveBeenCalledWith(REAL_ID, expect.anything());
    expect(blogsApi.publish).toHaveBeenNthCalledWith(2, REAL_ID);
  });

  it('the Publish button is disabled while a publish is in flight', async () => {
    let release: (v: unknown) => void = () => {};
    blogsApi.publish.mockImplementationOnce(
      () => new Promise((res) => { release = res; }),
    );
    await mount();
    await fillRequiredFields();

    await clickEnabled('Publish');

    // Poll rather than flushing a fixed number of times: how many ticks React
    // needs to commit the pending state varies with what else the suite has
    // scheduled, and a fixed flush made this pass alone and fail in a full run.
    await waitFor(() => {
      const publishButtons = buttonsLabelled('Publish');
      const stillEnabled = publishButtons.filter((b) => !b.disabled);
      if (stillEnabled.length) throw new Error('publish button still enabled');
    });

    // Every control that could fire a second publish is now unavailable —
    // either disabled or relabelled to "Publishing…".
    for (const btn of buttonsLabelled('Publish')) expect(btn.disabled).toBe(true);

    await act(async () => {
      release({ data: { id: REAL_ID, isPublished: true } });
      await Promise.resolve();
    });
    expect(blogsApi.create).toHaveBeenCalledTimes(1);
    expect(blogsApi.publish).toHaveBeenCalledTimes(1);
  });

  it('the sidebar Publish button is disabled until the post can actually be published', async () => {
    await mount();
    // Nothing typed yet: no title, no body.
    const publishButtons = buttonsLabelled('Publish');
    expect(publishButtons.length).toBeGreaterThan(0);
    for (const btn of publishButtons) {
      expect(btn.disabled).toBe(true);
    }
    // And the operator is told why rather than being left to click into a 500.
    expect(container.textContent).toContain('Add a title before publishing.');
  });
});

describe('publish on an existing blog', () => {
  it('flushes edits then publishes the real id, and never creates a second blog', async () => {
    routeId.current = REAL_ID;
    blogsApi.get.mockResolvedValue({
      data: {
        id: REAL_ID,
        title: 'Existing post',
        slug: 'existing-post',
        content: '<p>Body</p>',
        excerpt: null,
        coverImageUrl: null,
        authorName: null,
        isPublished: false,
        publishedAt: null,
        metaTitle: null,
        metaDescription: null,
      },
    });

    await mount();
    // Wait for the react-query fetch to resolve and seed the form; until it
    // does the title is empty and publishing is correctly refused.
    await waitFor(() => {
      if (!buttonsLabelled('Publish').some((b) => !b.disabled)) throw new Error('not hydrated');
    });

    const publishButton = buttonsLabelled('Publish').find((b) => !b.disabled);
    expect(publishButton, 'an existing draft with title and body should be publishable').toBeTruthy();

    await act(async () => {
      publishButton!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(blogsApi.create).not.toHaveBeenCalled();
    expect(blogsApi.update).toHaveBeenCalledWith(REAL_ID, expect.anything());
    expect(blogsApi.publish).toHaveBeenCalledWith(REAL_ID);
  });
});
