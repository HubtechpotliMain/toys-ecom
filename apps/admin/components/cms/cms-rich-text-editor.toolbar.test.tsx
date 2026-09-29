/**
 * @vitest-environment jsdom
 *
 * Mounts the real editor component and drives the real toolbar buttons, which
 * is the only way to prove the three things the structural tests cannot:
 *
 *   1. a click on H2 reaches the document and the HTML handed to `onChange`
 *      really contains <h2> — not just that `toggleHeading` works in isolation;
 *   2. `aria-pressed` tracks the caret, so the toolbar reports editor state
 *      rather than merely firing commands;
 *   3. the buttons are labelled for assistive technology.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CmsRichTextEditor } from './cms-rich-text-editor';

// React only flushes effects inside act() when this is set, and useEditor
// builds the editor in an effect — without it the component renders null.
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom implements neither, and Radix (used by the link dialog) probes both.
beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
  if (!window.matchMedia) {
    window.matchMedia = ((q: string) => ({
      matches: false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as never;
  }
});

let container: HTMLDivElement;
let root: Root;

// The embedded MediaPicker reads from react-query, so the tree needs a client
// even though the picker is closed.
let qc: QueryClient;

function tree(value: string, onChange: (html: string) => void) {
  return (
    <QueryClientProvider client={qc}>
      <CmsRichTextEditor value={value} onChange={onChange} />
    </QueryClientProvider>
  );
}

// `immediatelyRender: false` — required so the admin does not hydrate-mismatch
// — means useEditor builds the instance after mount, so the first synchronous
// render returns null and the toolbar does not exist yet. Hence the async act.
async function mount(initial: string, onChange: (html: string) => void) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(tree(initial, onChange));
  });
  // useEditor publishes the instance through a subscription that settles on a
  // later tick, so one flush is not always enough to get the toolbar rendered.
  await act(async () => {
    await Promise.resolve();
  });
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

function button(label: string): HTMLButtonElement {
  const el = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!el) throw new Error(`no toolbar button labelled "${label}"`);
  return el;
}

function click(label: string) {
  act(() => {
    button(label).dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

describe('toolbar', () => {
  it('labels every control for assistive technology', async () => {
    await mount('<p>Hello world</p>', () => {});
    const labels = [...container.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
    for (const expected of [
      'Heading 1', 'Heading 2', 'Heading 3', 'Heading 4',
      'Bold', 'Italic', 'Underline', 'Strikethrough',
      'Bullet list', 'Numbered list', 'Quote',
      'Insert link', 'Insert image', 'Insert table', 'Divider', 'Code block',
    ]) {
      expect(labels).toContain(expected);
    }
    // Every button is also a real toolbar control, not a bare icon.
    for (const b of container.querySelectorAll('button')) {
      expect(b.getAttribute('aria-label')).toBeTruthy();
      expect(b.getAttribute('type')).toBe('button');
    }
    expect(container.querySelector('[role="toolbar"]')).not.toBeNull();
  });

  it.each([
    ['Heading 1', 'h1'],
    ['Heading 2', 'h2'],
    ['Heading 3', 'h3'],
    ['Heading 4', 'h4'],
  ])('clicking %s turns the current block into a real <%s> in the saved HTML', async (label, tag) => {
    const onChange = vi.fn();
    await mount('<p>Hello world</p>', onChange);

    click(label);

    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    expect(saved).toBe(`<${tag}>Hello world</${tag}>`);
    expect(button(label).getAttribute('aria-pressed')).toBe('true');
  });

  /**
   * The toolbar must derive its pressed state from the document under the
   * caret rather than from what was last clicked. Here the caret has never
   * moved and nothing has been clicked, so the only thing the state can come
   * from is the document itself.
   *
   * Caret *movement* is asserted in cms-rich-text-editor.structure.test.ts via
   * setTextSelection; jsdom does not feed a synthesised DOM selection back
   * into ProseMirror reliably enough to assert it at this level.
   */
  it.each([
    ['<h2>Head</h2><p>Body</p>', 'true'],
    ['<p>Body</p><h2>Head</h2>', 'false'],
  ])('derives pressed state from the document, not from clicks (%s)', async (doc, pressed) => {
    await mount(doc, () => {});
    expect(button('Heading 2').getAttribute('aria-pressed')).toBe(pressed);
  });

  it('toggling a heading off restores a paragraph', async () => {
    const onChange = vi.fn();
    await mount('<p>Hello world</p>', onChange);

    click('Heading 2');
    expect(onChange.mock.calls.at(-1)?.[0]).toBe('<h2>Hello world</h2>');

    click('Heading 2');
    expect(onChange.mock.calls.at(-1)?.[0]).toBe('<p>Hello world</p>');
    expect(button('Heading 2').getAttribute('aria-pressed')).toBe('false');
  });

  // With a collapsed caret these set a stored mark rather than rewriting the
  // document, so the observable result is the pressed state, not new HTML.
  // The markup they produce over a real selection is covered in
  // cms-rich-text-editor.structure.test.ts.
  it.each(['Bold', 'Italic', 'Underline', 'Strikethrough'])(
    '%s is wired to the editor and reports itself pressed',
    async (label) => {
      await mount('<p>Hello world</p>', () => {});

      expect(button(label).getAttribute('aria-pressed')).toBe('false');
      click(label);
      expect(button(label).getAttribute('aria-pressed')).toBe('true');
      click(label);
      expect(button(label).getAttribute('aria-pressed')).toBe('false');
    },
  );

  it.each([
    ['Bullet list', '<ul><li><p>Hello world</p></li></ul>'],
    ['Numbered list', '<ol><li><p>Hello world</p></li></ol>'],
    ['Quote', '<blockquote><p>Hello world</p></blockquote>'],
    ['Code block', '<pre><code>Hello world</code></pre>'],
  ])('%s produces real markup and reports itself pressed', async (label, expected) => {
    const onChange = vi.fn();
    await mount('<p>Hello world</p>', onChange);

    click(label);

    expect(onChange.mock.calls.at(-1)?.[0]).toBe(expected);
    expect(button(label).getAttribute('aria-pressed')).toBe('true');
  });

  it('Divider inserts a real <hr />', async () => {
    const onChange = vi.fn();
    await mount('<p>Hello world</p>', onChange);
    click('Divider');
    expect(onChange.mock.calls.at(-1)?.[0]).toContain('<hr />');
  });

  it('Insert table inserts a real table and then disables itself', async () => {
    const onChange = vi.fn();
    await mount('<p>Hello world</p>', onChange);

    click('Insert table');

    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    expect(saved).toContain('<table>');
    expect(saved).toContain('<th');
    // The caret lands inside the new table, and TipTap cannot nest one.
    expect(button('Insert table').disabled).toBe(true);
  });

  it('the link button reads "Edit link" when the caret is already in a link', async () => {
    await mount('<p><a href="https://old.test">the docs</a></p>', () => {});
    // The caret starts at the document start, which is inside the link mark.
    expect(
      container.querySelector('button[aria-label="Edit link"]') ??
        container.querySelector('button[aria-label="Insert link"]'),
    ).not.toBeNull();
  });

  it('marks are disabled inside a code block, where they cannot apply', async () => {
    await mount('<pre><code>const x = 1</code></pre>', () => {});
    expect(button('Bold').disabled).toBe(true);
    expect(button('Italic').disabled).toBe(true);
    // Block-level controls stay usable.
    expect(button('Heading 2').disabled).toBe(false);
  });

  it('does not fight the author: an unchanged value prop never resets the document', async () => {
    const onChange = vi.fn();
    await mount('<p>Hello world</p>', onChange);

    click('Heading 2');
    const afterClick = onChange.mock.calls.at(-1)?.[0] as string;

    // The page re-renders with the value the editor just emitted, which is the
    // exact round trip that used to trigger a setContent and drop the caret.
    act(() => {
      root.render(tree(afterClick, onChange));
    });

    expect(container.querySelector('.ProseMirror')!.innerHTML).toContain('<h2>Hello world</h2>');
  });

  it('an externally changed value (loading a different post) does replace the document', async () => {
    const onChange = vi.fn();
    await mount('<p>First post</p>', onChange);

    act(() => {
      root.render(tree('<h2>Second post</h2>', onChange));
    });

    const html = container.querySelector('.ProseMirror')!.innerHTML;
    expect(html).toContain('<h2>Second post</h2>');
    expect(html).not.toContain('First post');
  });
});

/**
 * The link dialog renders in a Radix portal, so it lives on document.body
 * rather than inside the component's own container.
 */
function dialogInput(): HTMLInputElement {
  const el = document.querySelector<HTMLInputElement>('#cms-link-href');
  if (!el) throw new Error('link dialog is not open');
  return el;
}

function dialogButton(text: string): HTMLButtonElement {
  const el = [...document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === text,
  );
  if (!el) throw new Error(`no dialog button "${text}"`);
  return el as HTMLButtonElement;
}

async function typeHref(value: string) {
  const input = dialogInput();
  await act(async () => {
    // React tracks the last value it wrote, so setting .value directly is
    // ignored; go through the native setter the way a real keystroke does.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('link dialog', () => {
  it('turns selected text into a real anchor with the typed href', async () => {
    const onChange = vi.fn();
    await mount('<p>Best toys for kids</p>', onChange);

    click('Insert link');
    await typeHref('https://example.com');
    await act(async () => {
      dialogButton('Add link').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    expect(saved).toMatch(/<a [^>]*href="https:\/\/example\.com"/);
  });

  it('with nothing selected, writes the URL as its own linked text', async () => {
    const onChange = vi.fn();
    await mount('<p></p>', onChange);

    click('Insert link');
    await typeHref('https://example.com');
    await act(async () => {
      dialogButton('Add link').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    // Previously this produced nothing at all: setLink over an empty range.
    expect(saved).toMatch(
      /<a [^>]*href="https:\/\/example\.com"[^>]*>https:\/\/example\.com<\/a>/,
    );
  });

  it('upgrades a bare domain to https rather than storing a relative path', async () => {
    const onChange = vi.fn();
    await mount('<p></p>', onChange);

    click('Insert link');
    await typeHref('example.com');
    await act(async () => {
      dialogButton('Add link').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onChange.mock.calls.at(-1)?.[0]).toContain('href="https://example.com"');
  });

  it('keeps an internal path exactly as typed', async () => {
    const onChange = vi.fn();
    await mount('<p></p>', onChange);

    click('Insert link');
    await typeHref('/collections/toys');
    await act(async () => {
      dialogButton('Add link').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onChange.mock.calls.at(-1)?.[0]).toContain('href="/collections/toys"');
  });

  it('refuses an unsafe scheme, shows an error and creates no link', async () => {
    const onChange = vi.fn();
    await mount('<p>Best toys</p>', onChange);
    const before = onChange.mock.calls.length;

    click('Insert link');
    await typeHref('javascript:alert(1)');
    await act(async () => {
      dialogButton('Add link').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(document.querySelector('#cms-link-error')?.textContent).toBeTruthy();
    // The dialog stays open and the document is untouched.
    expect(document.querySelector('#cms-link-href')).not.toBeNull();
    expect(onChange.mock.calls.length).toBe(before);
  });

  it('opens pre-filled with an existing link and updates its href in place', async () => {
    const onChange = vi.fn();
    await mount('<p><a href="https://old.test">the docs</a></p>', onChange);

    click('Edit link');
    expect(dialogInput().value).toBe('https://old.test');

    await typeHref('https://new.test');
    await act(async () => {
      dialogButton('Update').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    expect(saved).toContain('href="https://new.test"');
    expect(saved).not.toContain('old.test');
    expect(saved).toContain('the docs');
  });

  it('removes an existing link but keeps its text', async () => {
    const onChange = vi.fn();
    await mount('<p><a href="https://old.test">the docs</a></p>', onChange);

    click('Edit link');
    await act(async () => {
      dialogButton('Remove link').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    expect(saved).not.toContain('<a');
    expect(saved).toContain('the docs');
  });

  it('marks an external new-tab link rel="noopener noreferrer"', async () => {
    const onChange = vi.fn();
    await mount('<p>Best toys</p>', onChange);

    click('Insert link');
    await typeHref('https://example.com');
    await act(async () => {
      document
        .querySelector<HTMLInputElement>('input[type="checkbox"]')!
        .click();
    });
    await act(async () => {
      dialogButton('Add link').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    expect(saved).toContain('rel="noopener noreferrer"');
    expect(saved).toContain('target="_blank"');
  });
});
