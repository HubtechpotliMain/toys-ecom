/**
 * @vitest-environment jsdom
 *
 * The package editor: validates input, demands a reason for a correction, and
 * is replaced by an explanation once a courier booking exists.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { OrderPackageCard, type PackageCardReadiness } from './order-package-card';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

let root: Root;
let container: HTMLDivElement;

const readiness = (over: Partial<PackageCardReadiness> = {}): PackageCardReadiness => ({
  ready: true,
  package: { weightGrams: 500, lengthCm: 25, widthCm: 15, heightCm: 8, source: 'MEASURED_PACKING' },
  chargeable: { actualKg: 0.5, volumetricKg: 0.6, chargeableKg: 1, basis: 'volumetric', divisor: 5000 },
  missing: { weight: false, length: false, width: false, height: false },
  variantsMissingWeight: [],
  variantsMissingDimensions: [],
  estimatedFromVariants: { weightGrams: 0, lengthCm: 0, widthCm: 0, heightCm: 0 },
  shipmentCreated: false,
  packageLocked: false,
  ...over,
});

async function mount(props: Partial<Parameters<typeof OrderPackageCard>[0]>) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root.render(<OrderPackageCard readiness={readiness()} canEdit saving={false} onSave={vi.fn()} {...props} />),
  );
}

function setValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
const byText = (re: RegExp) => [...document.querySelectorAll('button')].find((b) => re.test(b.textContent ?? '')) as HTMLButtonElement;
const dialogInputs = () => [...document.querySelectorAll('[role="dialog"] input')] as HTMLInputElement[];

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.replaceChildren();
});

describe('OrderPackageCard', () => {
  it('shows the measured package with its chargeable-weight estimate and source', async () => {
    await mount({});
    expect(container.textContent).toContain('0.500 kg');
    expect(container.textContent).toContain('25 × 15 × 8 cm');
    expect(container.textContent).toContain('1.0 kg');
    expect(container.textContent).toContain('Measured at packing');
  });

  it('says a catalogue figure is not a measurement', async () => {
    await mount({ readiness: readiness({ package: { weightGrams: 300, lengthCm: 10, widthCm: 10, heightCm: 5, source: 'VARIANT_DEFAULT' } }) });
    expect(container.textContent).toContain('Catalogue estimate (not measured)');
  });

  it('locks editing once a courier booking exists and explains the way out', async () => {
    await mount({ readiness: readiness({ packageLocked: true, awbCode: 'AWB123' }) });
    expect(byText(/Edit package/)).toBeUndefined();
    expect(container.textContent).toContain('AWB AWB123');
    expect(container.textContent).toMatch(/cancel the booking in the Shiprocket dashboard/i);
  });

  it('hides the editor from an admin without the shipping permission', async () => {
    await mount({ canEdit: false });
    expect(byText(/Edit package/)).toBeUndefined();
  });

  it('requires a reason to correct a measured package, and validates values', async () => {
    const onSave = vi.fn(async () => undefined);
    await mount({ onSave });
    await act(async () => byText(/Edit package/).click());
    const [weight, length] = dialogInputs();
    const save = () => byText(/^Save package$/);

    // Untouched values are valid but a correction still needs a reason.
    expect(save().disabled).toBe(true);

    await act(async () => setValue(weight!, '0'));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Weight must be greater than 0.');
    await act(async () => setValue(weight!, '0.75'));
    await act(async () => setValue(length!, '301'));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Length must be at most 300 cm.');
    await act(async () => setValue(length!, '30'));

    const reason = dialogInputs().at(-1)!;
    await act(async () => setValue(reason, 'Scale was mis-tared'));
    expect(save().disabled).toBe(false);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('chargeable ≈');

    await act(async () => save().click());
    expect(onSave).toHaveBeenCalledWith({ weightGrams: 750, lengthCm: 30, widthCm: 15, heightCm: 8, reason: 'Scale was mis-tared' });
  });

  it('shows the server refusal inside the dialog', async () => {
    const onSave = vi.fn(async () => {
      throw new Error('A Shiprocket shipment is already booked for this order.');
    });
    await mount({ onSave });
    await act(async () => byText(/Edit package/).click());
    await act(async () => setValue(dialogInputs().at(-1)!, 'Wrong weight entered'));
    await act(async () => byText(/^Save package$/).click());
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain('already booked');
  });
});
