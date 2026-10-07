// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Section, ChoiceRow, RowList, RowMeta, InlineAction, MoneyRow } from './CheckoutUI';
import { CheckoutProgress } from './CheckoutProgress';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * These pin the rules the checkout redesign is built on, because they are the
 * ones a later edit breaks without anything visibly failing:
 *
 *  - one container level (a section draws a surface; its rows never do);
 *  - every interactive element is at least 44px tall;
 *  - selection is announced by a real radio, not by colour alone.
 */

let container: HTMLDivElement;
let root: Root;

function render(ui: React.ReactElement) {
  act(() => root.render(ui));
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

/** Tailwind classes that draw a surface — the thing rows must never add. */
const SURFACE = /(^|\s)(rounded-friendly|shadow-soft|shadow-floating)(\s|$)/;

describe('Section', () => {
  it('is the only element that draws a surface', () => {
    render(
      <Section title="Shipping address" flush>
        <RowList>
          <ChoiceRow
            name="t"
            value="a"
            checked
            onSelect={() => {}}
            title="Ravindra jha"
          >
            <RowMeta>Bhind, Madhya Pradesh 477445</RowMeta>
          </ChoiceRow>
        </RowList>
      </Section>,
    );

    const section = container.querySelector('section')!;
    // Nothing inside the section repeats the panel treatment — this is the
    // card-inside-a-card failure the redesign exists to remove.
    const nested = [...section.querySelectorAll('*')].filter((el) =>
      SURFACE.test(el.className?.toString() ?? ''),
    );
    expect(nested).toEqual([]);
  });

  it('gives every section a heading, so the page has a real outline', () => {
    render(<Section title="Delivery">body</Section>);
    expect(container.querySelector('h2')?.textContent).toBe('Delivery');
  });
});

describe('ChoiceRow', () => {
  it('reports selection through a real radio input', () => {
    const onSelect = vi.fn();
    render(
      <ChoiceRow name="addr" value="a1" checked={false} onSelect={onSelect} title="Pick me" />,
    );
    const radio = container.querySelector<HTMLInputElement>('input[type="radio"]')!;
    expect(radio.value).toBe('a1');
    expect(radio.checked).toBe(false);
    act(() => radio.click());
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('makes the whole row the hit area, at no less than 56px', () => {
    render(<ChoiceRow name="addr" value="a1" checked onSelect={() => {}} title="Pick me" />);
    const label = container.querySelector('label')!;
    expect(label.className).toContain('min-h-[56px]');
    expect(container.querySelector('input[type="radio"]')!.closest('label')).toBe(label);
  });
});

describe('InlineAction', () => {
  it('reads as text but is sized as a control', () => {
    render(<InlineAction onClick={() => {}}>Change address</InlineAction>);
    const button = container.querySelector('button')!;
    expect(button.type).toBe('button');
    expect(button.className).toContain('min-h-[44px]');
  });
});

describe('MoneyRow', () => {
  it('gives the total more weight than any other line', () => {
    render(
      <>
        <MoneyRow label="MRP" value="₹1,249" />
        <MoneyRow label="Total" value="₹1,021" total />
      </>,
    );
    const [mrp, total] = [...container.children] as HTMLElement[];
    expect(mrp!.className).toContain('text-[14px]');
    expect(total!.className).toContain('font-bold');
  });
});

describe('CheckoutProgress', () => {
  it('names the current step and its position, not just a number', () => {
    render(<CheckoutProgress current="payment" />);
    // The heading names the step in full; the stage list below it uses the
    // short form. Checkout never prints the same name twice at two sizes.
    expect(container.querySelector('h2')?.textContent).toBe('Payment method');
    expect(container.textContent).toContain('Step 3 of 4');
  });

  it('marks the current step for assistive tech', () => {
    render(<CheckoutProgress current="delivery" />);
    const current = container.querySelector('[aria-current="step"]');
    expect(current?.textContent).toContain('Delivery');
  });
});
