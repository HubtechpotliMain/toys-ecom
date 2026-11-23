/**
 * @vitest-environment jsdom
 *
 * A Claude draft is shown beside the live value; fact-check flags are visible
 * and change the Approve button's wording; an edit is sent only when the text
 * actually changed.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ClaudeDraftField, displayValue } from './claude-draft-field';
import type { ReviewField } from '@/lib/api/claude';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

const field = (over: Partial<ReviewField> = {}): ReviewField => ({
  draftId: 'd1',
  contentType: 'description',
  draft: 'Seven beech wood rings.',
  live: 'Old copy.',
  model: 'claude-opus-5-5',
  issues: [],
  ...over,
});

async function mount(f: ReviewField, onApprove = vi.fn(), onReject = vi.fn()) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<ClaudeDraftField field={f} busy={false} onApprove={onApprove} onReject={onReject} />));
  return { onApprove, onReject };
}

const button = (label: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent === label) as HTMLButtonElement | undefined;

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ClaudeDraftField', () => {
  it('shows the live value and the draft side by side', async () => {
    await mount(field());
    expect(container.textContent).toContain('Old copy.');
    expect(container.textContent).toContain('Seven beech wood rings.');
  });

  it('shows fact-check flags and asks for a deliberate approval', async () => {
    const { onApprove } = await mount(
      field({ issues: [{ kind: 'certification', snippet: 'BIS', message: 'Mentions BIS but no compliance fact does.' }] }),
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Mentions BIS');
    expect(button('Approve')).toBeUndefined();
    await act(async () => button('Approve despite flags')!.click());
    expect(onApprove).toHaveBeenCalledWith(undefined);
  });

  it('sends edited text only when it changed', async () => {
    const { onApprove } = await mount(field());
    await act(async () => button('Edit')!.click());
    const textarea = container.querySelector('textarea')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(textarea, 'Seven smooth beech wood rings.');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => button('Approve edited text')!.click());
    expect(onApprove).toHaveBeenCalledWith('Seven smooth beech wood rings.');
  });

  it('rejects without approving', async () => {
    const { onApprove, onReject } = await mount(field());
    await act(async () => button('Reject')!.click());
    expect(onReject).toHaveBeenCalledOnce();
    expect(onApprove).not.toHaveBeenCalled();
  });
});

describe('displayValue', () => {
  it('renders FAQ and feature lists as readable lines', () => {
    expect(displayValue('faqs', '[{"question":"Age?","answer":"1 to 3 years."}]')).toBe('Q: Age?\nA: 1 to 3 years.');
    expect(displayValue('key_features', [{ title: 'Beech wood', description: 'Smooth.' }])).toBe('• Beech wood — Smooth.');
    expect(displayValue('description', null)).toBe('');
  });
});
