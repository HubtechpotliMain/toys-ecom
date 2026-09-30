import { describe, expect, it } from 'vitest';
import { addressSchema } from '@repo/types';
import {
  blankCheckoutAddress,
  describeAddressErrors,
  toCheckoutAddress,
} from '@/lib/checkout-address';

/**
 * `/users/me/addresses` returns raw `addresses` rows. `email`, `line2`,
 * `landmark` and `type` are nullable columns, and the row carries DB-only
 * fields on top. Both facts used to reach the checkout form untouched, and
 * `addressSchema` rejected the nulls on fields that have no input to
 * highlight — Continue failed with every visible field correctly filled in.
 */
const SAVED_ROW = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: 'aaaaaaaa-1111-4111-8111-111111111111',
  fullName: 'Ravindra jha',
  phone: '8823096882',
  email: null,
  line1: 'B1 192 C old Railway Line',
  line2: null,
  landmark: null,
  city: 'Bhind',
  state: 'Madhya Pradesh',
  postalCode: '477445',
  country: 'IN',
  type: null,
  isDefault: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
};

describe('addressSchema', () => {
  it('accepts the nulls the addresses table allows', () => {
    const result = addressSchema.safeParse(SAVED_ROW);
    expect(result.success).toBe(true);
  });

  it('still rejects genuinely bad values', () => {
    const result = addressSchema.safeParse({ ...SAVED_ROW, postalCode: '47744', phone: '12345' });
    expect(result.success).toBe(false);
    const paths = result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['postalCode', 'phone']));
  });

  it('rejects a malformed email rather than silently dropping it', () => {
    expect(addressSchema.safeParse({ ...SAVED_ROW, email: 'not-an-email' }).success).toBe(false);
  });
});

describe('toCheckoutAddress', () => {
  it('turns a saved row into the canonical checkout shape', () => {
    const address = toCheckoutAddress(SAVED_ROW);
    expect(address).toEqual({
      id: SAVED_ROW.id,
      fullName: 'Ravindra jha',
      phone: '8823096882',
      email: undefined,
      line1: 'B1 192 C old Railway Line',
      line2: undefined,
      landmark: undefined,
      city: 'Bhind',
      state: 'Madhya Pradesh',
      postalCode: '477445',
      country: 'IN',
      type: 'home',
      isDefault: true,
    });
    // DB-only fields never travel with the order.
    expect(Object.keys(address)).not.toContain('userId');
    expect(Object.keys(address)).not.toContain('createdAt');
    expect(Object.keys(address)).not.toContain('deletedAt');
  });

  it('produces the same shape from manual form values', () => {
    const manual = toCheckoutAddress({
      fullName: 'Ravindra jha',
      phone: '8823096882',
      line1: 'B1 192 C old Railway Line',
      line2: '',
      city: 'Bhind',
      state: 'Madhya Pradesh',
      postalCode: '477445',
    });
    const saved = toCheckoutAddress(SAVED_ROW);
    delete saved.id;
    delete saved.isDefault;
    expect(manual).toEqual(saved);
    expect(addressSchema.safeParse(manual).success).toBe(true);
  });

  it('starts a new address blank rather than seeded from a saved one', () => {
    const blank = blankCheckoutAddress();
    expect(blank.id).toBeUndefined();
    expect(blank.fullName).toBe('');
    expect(blank.country).toBe('IN');
  });
});

describe('describeAddressErrors', () => {
  it('names the single field that is wrong', () => {
    expect(describeAddressErrors(['postalCode'])).toBe('Please enter a valid PIN code.');
  });

  it('lists every field that is wrong', () => {
    expect(describeAddressErrors(['fullName', 'city', 'phone'])).toBe(
      'Please check your full name, city / district and phone number.',
    );
  });

  it('never leaves the shopper with an empty instruction', () => {
    expect(describeAddressErrors(['somethingUnknown'])).toBe(
      'Please check your address and try again.',
    );
  });
});
