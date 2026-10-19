/**
 * @vitest-environment jsdom
 *
 * "Record COD collection" must only appear when the API says it may, must not
 * submit a short/excess amount, and must show a server refusal.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { OrderDetail } from '@/lib/api';
import { RecordCodCollection, istToday } from './record-cod-collection';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

let root: Root;
let container: HTMLDivElement;

const order = (codCollection: OrderDetail['codCollection']) =>
  ({ id: 'o1', orderNumber: 'ORD-9', totalAmount: '508.00', paymentMethod: 'cod', codCollection }) as unknown as OrderDetail;

async function mount(props: Partial<Parameters<typeof RecordCodCollection>[0]>) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <RecordCodCollection
        order={order({ expectedAmount: '508.00', blocker: null })}
        canRecord
        pending={false}
        onSubmit={vi.fn()}
        {...props}
      />,
    ),
  );
}

function setValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const byText = (re: RegExp) => [...document.querySelectorAll('button')].find((b) => re.test(b.textContent ?? '')) as HTMLButtonElement;

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.replaceChildren();
});

describe('RecordCodCollection', () => {
  it('offers nothing once collection is recorded, and explains other blockers', async () => {
    await mount({ order: order({ expectedAmount: '508.00', blocker: { code: 'COD_ALREADY_COLLECTED', message: 'x' } }) });
    expect(container.textContent).toBe('');
    await act(async () => root.unmount());
    await mount({ order: order({ expectedAmount: '508.00', blocker: { code: 'COD_NOT_DELIVERED', message: 'Only after delivery.' } }) });
    expect(container.textContent).toContain('Only after delivery.');
    expect(container.querySelector('button')).toBeNull();
  });

  it('tells an admin without the payments permission instead of showing the button', async () => {
    await mount({ canRecord: false });
    expect(container.textContent).toContain('needs the payments permission');
    expect(container.querySelector('button')).toBeNull();
  });

  it('blocks a mismatched amount and submits the full total with a reference', async () => {
    const onSubmit = vi.fn(async () => undefined);
    await mount({ onSubmit });
    await act(async () => byText(/Record COD collection/).click());
    const inputs = [...document.querySelectorAll('[role="dialog"] input')] as HTMLInputElement[];
    const [amount, reference] = inputs;
    await act(async () => setValue(reference!, 'UTR123456'));
    await act(async () => setValue(amount!, '500'));
    expect(byText(/received$/).disabled).toBe(true);
    await act(async () => setValue(amount!, '508'));
    expect(byText(/received$/).disabled).toBe(false);
    await act(async () => byText(/received$/).click());
    expect(onSubmit).toHaveBeenCalledWith({ amount: 508, reference: 'UTR123456', collectedOn: istToday(), notes: undefined });
  });

  it('shows the server refusal in the dialog', async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error('COD collection is already recorded for this order.');
    });
    await mount({ onSubmit });
    await act(async () => byText(/Record COD collection/).click());
    const [, reference] = [...document.querySelectorAll('[role="dialog"] input')] as HTMLInputElement[];
    await act(async () => setValue(reference!, 'UTR123456'));
    await act(async () => byText(/received$/).click());
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain('already recorded');
  });
});
