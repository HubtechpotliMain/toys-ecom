// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { OtpField } from './OtpField';

// Without this React treats act() as a no-op and warns; state updates would
// then be asserted before they had flushed.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * These cover the two behaviours the old checkout OTP step got wrong:
 * it set a "Verifying…" flag that had no path back to false on the success
 * branch, so the spinner stuck forever; and it could not distinguish "the
 * backend confirmed this code" from "the request finished".
 *
 * Nothing here stubs an animation library: the field animates with CSS
 * keyframes, which jsdom simply ignores.
 */

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render(ui: React.ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root!.render(ui); });
  return container;
}

afterEach(() => {
  act(() => { root?.unmount(); });
  container?.remove();
  container = null;
  root = null;
});

const cells = () =>
  [...document.querySelectorAll<HTMLInputElement>('input[aria-label^="Digit"]')];

/** Drives a React controlled input the way a real keystroke does. */
function typeInto(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/**
 * Types a full code. Targets each cell by index rather than by
 * `document.activeElement` — jsdom does not model focus faithfully enough to
 * drive the sequence. Auto-advance itself is asserted separately.
 */
function typeCode(code: string) {
  [...code].forEach((ch, i) => {
    const el = cells()[i];
    if (el && !el.disabled) typeInto(el, ch);
  });
}

/**
 * Which cell the component considers active. jsdom does not model
 * document.activeElement reliably for these inputs, so this reads the cell the
 * component itself marks as current.
 */
const activeCellIndex = () => cells().findIndex((c) => c.dataset.active === 'true');

const statusText = () => document.querySelector('[aria-live="polite"]')?.textContent ?? '';

/** A promise whose resolution the test controls, to observe the in-flight state. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('OtpField — entry', () => {
  it('renders one labelled cell per digit and focuses the first', () => {
    render(<OtpField onComplete={async () => true} />);
    expect(cells()).toHaveLength(6);
    expect(activeCellIndex()).toBe(0);
  });

  it('advances focus as each digit is entered', () => {
    render(<OtpField onComplete={async () => true} />);
    typeInto(cells()[0]!, '1');
    expect(cells()[0]!.value).toBe('1');
    expect(activeCellIndex()).toBe(1);
  });

  it('spreads a pasted code across every cell and submits it', async () => {
    const onComplete = vi.fn(async () => true);
    render(<OtpField onComplete={onComplete} />);

    await act(async () => {
      const e = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'clipboardData', { value: { getData: () => '966926' } });
      cells()[0]!.dispatchEvent(e);
    });

    expect(cells().map((c) => c.value)).toEqual(['9', '6', '6', '9', '2', '6']);
    expect(onComplete).toHaveBeenCalledWith('966926');
  });

  it('ignores non-digits', () => {
    render(<OtpField onComplete={async () => true} />);
    typeInto(cells()[0]!, 'a');
    expect(cells()[0]!.value).toBe('');
  });

  it('backspace clears the current cell, then steps back', () => {
    render(<OtpField onComplete={async () => true} />);
    typeInto(cells()[0]!, '1');
    typeInto(cells()[1]!, '2');

    // Caret is on cell 3; cell 3 is empty, so this clears cell 2.
    act(() => {
      cells()[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    });
    expect(cells().map((c) => c.value)).toEqual(['1', '', '', '', '', '']);
    expect(activeCellIndex()).toBe(1);
  });
});

/**
 * `cn` in this repo is a plain join — there is no tailwind-merge — so two
 * conflicting utilities both land on the element and CSS source order silently
 * picks the winner. That is a whole bug class, not a one-off: it is how the
 * success state kept an orange `border-joy-400` while also carrying
 * `border-emerald-500`, and rendered the wrong colour.
 */
describe('OtpField — one class per CSS property', () => {
  const borderClasses = (el: Element) =>
    el.className.split(/\s+/).filter((c) => /^border-(?!0|2|4|8)[a-z]/.test(c));
  const bgClasses = (el: Element) =>
    el.className.split(/\s+/).filter((c) => /^bg-/.test(c));

  it('emits exactly one border colour and one background per cell while idle', () => {
    render(<OtpField onComplete={async () => true} />);
    for (const cell of cells()) {
      expect(borderClasses(cell)).toHaveLength(1);
      expect(bgClasses(cell)).toHaveLength(1);
    }
  });

  it('turns the cells green on success, with no competing border colour', async () => {
    render(<OtpField onComplete={async () => true} />);

    await act(async () => { typeCode('966926'); });

    for (const cell of cells()) {
      expect(borderClasses(cell)).toEqual(['border-emerald-500']);
      expect(bgClasses(cell)).toEqual(['bg-emerald-50']);
    }
  });

  it('turns the cells red on failure, with no competing border colour', async () => {
    render(<OtpField onComplete={async () => false} error="Incorrect OTP." />);

    await act(async () => { typeCode('111111'); });

    for (const cell of cells()) {
      expect(borderClasses(cell)).toEqual(['border-destructive']);
    }
  });

  it('emits exactly one border colour while verifying', async () => {
    const d = deferred<boolean>();
    render(<OtpField onComplete={() => d.promise} />);

    typeCode('966926');

    for (const cell of cells()) {
      expect(borderClasses(cell)).toHaveLength(1);
    }
    await act(async () => { d.resolve(true); await d.promise; });
  });
});

describe('OtpField — verification state is the real state', () => {
  it('submits once the last digit lands, and shows Verifying while in flight', async () => {
    const d = deferred<boolean>();
    const onComplete = vi.fn(() => d.promise);
    render(<OtpField onComplete={onComplete} />);

    typeCode('966926');

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith('966926');
    expect(statusText()).toContain('Verifying');
    // Locked so a second submit cannot race the first.
    expect(cells().every((c) => c.disabled)).toBe(true);

    await act(async () => { d.resolve(true); await d.promise; });

    expect(statusText()).toContain('Verified');
  });

  it('never shows success when the backend rejects the code', async () => {
    render(<OtpField onComplete={async () => false} error="Incorrect OTP. Please try again." />);

    await act(async () => { typeCode('111111'); });

    expect(statusText()).not.toContain('Verified');
    expect(statusText()).toContain('Incorrect OTP');
  });

  it('leaves the field usable after a failure — no stuck Verifying state', async () => {
    // This is the regression: the old component set `verifying` true and only
    // ever cleared it from a thrown error, so a resolved failure hung forever.
    render(<OtpField onComplete={async () => false} />);

    await act(async () => { typeCode('111111'); });

    expect(statusText()).not.toContain('Verifying');
    expect(cells().every((c) => c.disabled)).toBe(false);
    expect(cells().map((c) => c.value)).toEqual(['', '', '', '', '', '']);
    expect(activeCellIndex()).toBe(0);
  });

  it('a rejected promise is a failure, not a hang', async () => {
    render(<OtpField onComplete={async () => { throw new Error('network'); }} />);

    await act(async () => { typeCode('111111'); });

    expect(statusText()).not.toContain('Verifying');
    expect(cells().every((c) => c.disabled)).toBe(false);
  });

  it('retries after a failure with the corrected code', async () => {
    const onComplete = vi.fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    render(<OtpField onComplete={onComplete} />);

    await act(async () => { typeCode('111111'); });
    await act(async () => { typeCode('222222'); });

    expect(onComplete).toHaveBeenNthCalledWith(1, '111111');
    expect(onComplete).toHaveBeenNthCalledWith(2, '222222');
    expect(statusText()).toContain('Verified');
  });

  it('stays locked after success so the code cannot be resubmitted', async () => {
    const onComplete = vi.fn(async () => true);
    render(<OtpField onComplete={onComplete} />);

    await act(async () => { typeCode('966926'); });

    expect(cells().every((c) => c.disabled)).toBe(true);
    typeInto(cells()[0]!, '5');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
