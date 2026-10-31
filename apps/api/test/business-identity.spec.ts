import { describe, expect, it } from 'vitest';
import {
  BUSINESS_IDENTITY,
  DEFAULT_SITE_CHROME,
  LEGACY_BUSINESS_IDENTITY,
  RETIRED_GSTINS,
  isValidGstin,
  mentionsRetiredEntity,
  normalizeSiteChromeContact,
  snapshotBusinessIdentity,
  stateCodeFromGstin,
} from '@repo/types';
import { sellerForInvoice } from '../src/modules/invoices/invoice.service';
import { buildInvoiceModel } from '../src/modules/invoices/invoice-model';

describe('active business identity', () => {
  it('carries the verified-as-provided Matosia Infotech details', () => {
    expect(BUSINESS_IDENTITY.legalName).toBe('Matosia Infotech');
    expect(BUSINESS_IDENTITY.brandName).toBe('Khilona Junction');
    expect(BUSINESS_IDENTITY.gstin).toBe('07EPFPK1839K1ZL');
    expect(BUSINESS_IDENTITY.registeredAddress).toBe('C-52A, LGF, Kalkaji, New Delhi 110019');
  });

  it('has a structurally valid GSTIN whose state code matches the configured state', () => {
    expect(isValidGstin(BUSINESS_IDENTITY.gstin)).toBe(true);
    expect(stateCodeFromGstin(BUSINESS_IDENTITY.gstin)).toBe(BUSINESS_IDENTITY.stateCode);
  });

  it('rejects the malformed 14-character GSTIN that was once stored', () => {
    expect(isValidGstin('07EPFK1839K1ZL')).toBe(false);
  });

  it('never reuses a retired GSTIN', () => {
    expect(RETIRED_GSTINS.has(BUSINESS_IDENTITY.gstin)).toBe(false);
    expect(RETIRED_GSTINS.has(LEGACY_BUSINESS_IDENTITY.gstin)).toBe(true);
  });
});

describe('historical invoice protection', () => {
  it('uses the stored snapshot, not the current identity, for an issued invoice', () => {
    const old = { ...snapshotBusinessIdentity(LEGACY_BUSINESS_IDENTITY), version: 'legacy-pre-matosia' };
    const seller = sellerForInvoice({ sellerSnapshot: old, gstin: old.gstin });
    expect(seller.legalName).toBe('TECHPOTLI E-COMMERCE PRIVATE LIMITED');
    expect(seller.gstin).toBe('07AAMCT2923C1Z9');
  });

  it('reproduces a snapshot-less legacy row under the identity it recorded', () => {
    const seller = sellerForInvoice({ sellerSnapshot: null, gstin: '07EPFK1839K1ZL' });
    expect(seller.legalName).toBe(LEGACY_BUSINESS_IDENTITY.legalName);
    expect(seller.gstin).toBe('07EPFK1839K1ZL');
  });

  it('snapshots the new identity for new invoices', () => {
    const snap = snapshotBusinessIdentity();
    expect(snap.legalName).toBe('Matosia Infotech');
    expect(snap.gstin).toBe('07EPFPK1839K1ZL');
    expect(snap.version).toBeTruthy();
  });
});

describe('GST split is unaffected by the identity change', () => {
  const base = {
    items: [{ productName: 'Toy', quantity: 1, unitPrice: 118, totalPrice: 118, gstRate: 18 }],
    order: { subtotal: 118, discountAmount: 0, shippingAmount: 0, taxAmount: 18, totalAmount: 118 },
    sellerStateCode: stateCodeFromGstin(BUSINESS_IDENTITY.gstin),
  };

  it('splits CGST/SGST for a Delhi buyer', () => {
    const { totals } = buildInvoiceModel({ ...base, buyerState: 'Delhi' });
    expect(totals.interState).toBe(false);
    expect(totals.cgst).toBe(9);
    expect(totals.sgst).toBe(9);
    expect(totals.igst).toBe(0);
  });

  it('charges IGST for a Karnataka buyer', () => {
    const { totals } = buildInvoiceModel({ ...base, buyerState: 'Karnataka' });
    expect(totals.interState).toBe(true);
    expect(totals.igst).toBe(18);
    expect(totals.cgst).toBe(0);
  });
});

describe('storefront chrome cached from before the migration', () => {
  it('replaces a saved old GSTIN and old legal-entity line', () => {
    const stale = {
      ...DEFAULT_SITE_CHROME,
      contactGstin: '07AAMCT2923C1Z9',
      legalEntityText: 'Khilona Junction is under TECHPOTLI E-COMMERCE PRIVATE LIMITED',
    };
    const fixed = normalizeSiteChromeContact(stale);
    expect(fixed.contactGstin).toBe('07EPFPK1839K1ZL');
    expect(mentionsRetiredEntity(fixed.legalEntityText)).toBe(false);
    expect(fixed.legalEntityText).toContain('Matosia Infotech');
  });

  it('replaces the retired customer-care number', () => {
    expect(DEFAULT_SITE_CHROME.contactPhone).toBe('+91 99114 75599');
    const stale = { ...DEFAULT_SITE_CHROME, contactPhone: '+91 94303 96688' };
    expect(normalizeSiteChromeContact(stale).contactPhone).toBe('+91 99114 75599');
  });

  it('keeps an admin-customised line that does not name the retired entity', () => {
    const custom = { ...DEFAULT_SITE_CHROME, legalEntityText: 'A brand of Matosia Infotech' };
    expect(normalizeSiteChromeContact(custom).legalEntityText).toBe('A brand of Matosia Infotech');
  });
});
