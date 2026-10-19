// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CheckoutPaymentMethods } from './CheckoutPaymentMethods';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The payment selector is a redesign of the markup only, so these tests pin the
 * contract that must NOT have changed: two options, the same two values, and
 * `onChange` firing exactly once with the value the checkout store expects.
 *
 * They also cover the accessibility properties the redesign depends on — real
 * radio inputs rather than clickable divs — because the visual card is what
 * tempts an implementation into dropping them.
 */

let container: HTMLDivElement;
let root: Root;

function render(ui: React.ReactElement) {
  act(() => {
    root.render(ui);
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const radios = () =>
  [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')];

describe('CheckoutPaymentMethods', () => {
  it('offers exactly the two methods the checkout supports', () => {
    render(<CheckoutPaymentMethods value="online" onChange={() => {}} />);
    expect(radios().map((r) => r.value)).toEqual(['online', 'cod']);
  });

  it('uses real radio inputs in a labelled radiogroup, not clickable divs', () => {
    render(<CheckoutPaymentMethods value="online" onChange={() => {}} />);
    const group = container.querySelector('[role="radiogroup"]');
    expect(group).not.toBeNull();
    expect(group?.getAttribute('aria-label')).toBe('Payment method');
    // Each radio is wrapped in its own <label>, so the whole card is the hit area.
    expect(radios().every((r) => r.closest('label') !== null)).toBe(true);
  });

  it('reflects the selected value rather than holding its own state', () => {
    render(<CheckoutPaymentMethods value="cod" onChange={() => {}} />);
    const [online, cod] = radios();
    expect(online!.checked).toBe(false);
    expect(cod!.checked).toBe(true);
  });

  it('reports the chosen method once, with the stored value', () => {
    const onChange = vi.fn();
    render(<CheckoutPaymentMethods value="online" onChange={onChange} />);
    act(() => {
      radios()[1]!.click();
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('cod');
  });

  it('names both methods in words, so the choice never rests on colour', () => {
    render(<CheckoutPaymentMethods value="online" onChange={() => {}} />);
    const text = container.textContent ?? '';
    expect(text).toContain('Pay online');
    expect(text).toContain('Cash on delivery');
  });

  // The rails are descriptive copy for Cashfree's hosted page. If any of them
  // ever became a control, a shopper could tap "UPI" expecting a direct
  // integration that does not exist.
  it('renders the online rails as text, never as tappable controls', () => {
    render(<CheckoutPaymentMethods value="online" onChange={() => {}} />);
    expect(container.textContent).toContain('UPI');
    expect(container.querySelectorAll('button').length).toBe(0);
    expect(radios()).toHaveLength(2);
  });

  it('describes COD as paying at the doorstep, with no fee badge when none is passed', () => {
    render(<CheckoutPaymentMethods value="cod" onChange={() => {}} />);
    expect(container.textContent).toContain('Pay when your order arrives at your doorstep');
    expect(container.textContent).not.toMatch(/\+₹/);
  });

  it('shows only a COD fee that was actually supplied, as a +₹ badge and no extra sentence', () => {
    render(<CheckoutPaymentMethods value="cod" onChange={() => {}} codFee="₹10" />);
    expect(container.textContent).toContain('+₹10');
    expect(container.textContent).not.toContain('additional charge');
  });
});
