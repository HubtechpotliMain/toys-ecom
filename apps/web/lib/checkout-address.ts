import type { Address } from '@repo/types';

/**
 * The one shape checkout works in.
 *
 * Two sources feed the shipping address and they do NOT look alike:
 *
 *  - the address book (`GET /users/me/addresses`) hands back raw `addresses`
 *    rows — nullable `email`/`line2`/`landmark`/`type`, plus `userId`,
 *    `createdAt`, `updatedAt`, `deletedAt` that mean nothing to checkout;
 *  - the manual form hands back exactly the fields it renders.
 *
 * Feeding either one straight into checkout state is what made a saved address
 * poison the "add a new address" form: its `null`s stayed in the form values,
 * `addressSchema` rejected them, and Continue failed with every visible field
 * filled in. Normalising both sources here means validation, the store, the
 * /checkout/validate call and order creation all see the same object.
 */
export function toCheckoutAddress(input: Record<string, unknown>): Address {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const optional = (v: unknown) => {
    const s = text(v);
    return s === '' ? undefined : s;
  };
  return {
    ...(typeof input.id === 'string' && input.id ? { id: input.id } : {}),
    fullName: text(input.fullName),
    phone: text(input.phone),
    email: optional(input.email),
    line1: text(input.line1),
    line2: optional(input.line2),
    landmark: optional(input.landmark),
    city: text(input.city),
    state: text(input.state),
    postalCode: text(input.postalCode),
    country: text(input.country) || 'IN',
    type: (optional(input.type) as Address['type']) ?? 'home',
    ...(typeof input.isDefault === 'boolean' ? { isDefault: input.isDefault } : {}),
  };
}

/** A pristine manual-entry address — never seeded from a saved one. */
export function blankCheckoutAddress(): Address {
  return {
    fullName: '',
    phone: '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'IN',
    type: 'home',
  };
}

const ADDRESS_FIELD_LABELS: Record<string, string> = {
  fullName: 'full name',
  phone: 'phone number',
  email: 'email address',
  line1: 'address line 1',
  line2: 'address line 2',
  landmark: 'landmark',
  city: 'city / district',
  state: 'state',
  postalCode: 'PIN code',
  country: 'country',
};

/**
 * Turn the resolver's field errors into something a shopper can act on.
 *
 * The old copy — "Please complete the highlighted address fields." — was a
 * dead end whenever the invalid field had no visible input (it named nothing,
 * and nothing was highlighted). Naming the fields keeps the message honest
 * even if a non-rendered field ever fails again.
 */
export function describeAddressErrors(fieldKeys: string[]): string {
  const names = Array.from(
    new Set(fieldKeys.map((k) => ADDRESS_FIELD_LABELS[k]).filter((v): v is string => !!v)),
  );
  if (names.length === 0) return 'Please check your address and try again.';
  if (names.length === 1) return `Please enter a valid ${names[0]}.`;
  const last = names[names.length - 1]!;
  return `Please check your ${names.slice(0, -1).join(', ')} and ${last}.`;
}
