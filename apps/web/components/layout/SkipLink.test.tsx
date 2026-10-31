// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SkipLink } from './SkipLink';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = root = null;
});

function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<SkipLink />));
  return container.querySelector('a')!;
}

describe('SkipLink', () => {
  it('is a real link to the main landmark with an accessible name', () => {
    const link = render();
    expect(link.getAttribute('href')).toBe('#main-content');
    expect(link.textContent).toBe('Skip to main content');
  });

  it('is visually hidden until keyboard focus', () => {
    const classes = render().className.split(/\s+/);
    expect(classes).toContain('sr-only');
    expect(classes).toContain('focus-visible:not-sr-only');
    // A plain :focus reveal is what put it on screen after taps and clicks.
    expect(classes.some((c) => c.startsWith('focus:'))).toBe(false);
  });

  it('is a strong, high-contrast target when shown', () => {
    const classes = render().className.split(/\s+/);
    for (const c of ['focus-visible:fixed', 'focus-visible:z-tooltip', 'focus-visible:bg-primary', 'focus-visible:text-primary-foreground', 'focus-visible:ring-2']) {
      expect(classes).toContain(c);
    }
  });
});
