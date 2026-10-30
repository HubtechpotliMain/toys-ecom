import { describe, expect, it } from 'vitest';
import {
  buildInvoiceModel,
  formatInvoiceDate,
  isValidGstin,
  money,
  stateCodeFor,
  stateCodeFromGstin,
} from '../src/modules/invoices/invoice-model';

const GSTIN = '07EPFPK1839K1ZL';

describe('GSTIN handling', () => {
  it('accepts the configured Khilona Junction GSTIN', () => {
    expect(isValidGstin(GSTIN)).toBe(true);
  });

  it('reads the seller state code from the GSTIN', () => {
    expect(stateCodeFromGstin(GSTIN)).toBe('07');
  });

  it('rejects structurally invalid values rather than accepting them silently', () => {
    expect(isValidGstin('07EPFK1839K1Z')).toBe(false);
    expect(isValidGstin('')).toBe(false);
    expect(isValidGstin(null)).toBe(false);
  });

  it('maps state names to GST codes case-insensitively', () => {
    expect(stateCodeFor('Delhi')).toBe('07');
    expect(stateCodeFor('  madhya pradesh ')).toBe('23');
    expect(stateCodeFor('Atlantis')).toBeNull();
  });
});

describe('money', () => {
  it('uses Indian digit grouping', () => {
    expect(money(1591)).toBe('INR 1,591.00');
    expect(money(1234567.5)).toBe('INR 12,34,567.50');
    expect(money(999)).toBe('INR 999.00');
    expect(money(0)).toBe('INR 0.00');
  });

  it('avoids the rupee sign, which PDFKit standard fonts cannot render', () => {
    expect(money(100)).not.toContain('₹');
  });
});

describe('formatInvoiceDate', () => {
  it('formats in IST, long form', () => {
    expect(formatInvoiceDate('2026-09-26T10:00:00Z')).toBe('26 September 2026');
  });

  it('uses the Indian calendar day, not the UTC one', () => {
    expect(formatInvoiceDate('2026-09-26T20:00:00Z')).toBe('27 September 2026');
  });
});

const SINGLE_ITEM = {
  items: [
    {
      productName: 'Avenger Super Hero Action Figure Set',
      variantSku: 'AVN-DEFAULT',
      hsnCode: '9503',
      quantity: 1,
      unitPrice: '1591.00',
      totalPrice: '1591.00',
      discountAmount: '0',
      gstRate: '18',
    },
  ],
  order: {
    subtotal: '1591.00',
    discountAmount: '0',
    shippingAmount: '0',
    taxAmount: '242.69',
    totalAmount: '1591.00',
  },
  sellerStateCode: '07',
};

describe('buildInvoiceModel — tax treatment', () => {
  it('splits CGST and SGST for an intra-state supply', () => {
    const { taxRows, totals } = buildInvoiceModel({ ...SINGLE_ITEM, buyerState: 'Delhi' });
    expect(totals.interState).toBe(false);
    expect(totals.igst).toBe(0);
    expect(totals.cgst + totals.sgst).toBeCloseTo(totals.totalTax, 2);
    expect(taxRows).toHaveLength(1);
    expect(taxRows[0]!.gstRate).toBe(18);
  });

  it('charges IGST for an inter-state supply', () => {
    const { totals } = buildInvoiceModel({ ...SINGLE_ITEM, buyerState: 'Madhya Pradesh' });
    expect(totals.interState).toBe(true);
    expect(totals.cgst).toBe(0);
    expect(totals.sgst).toBe(0);
    expect(totals.igst).toBeCloseTo(totals.totalTax, 2);
  });

  it('treats an unknown buyer state as intra-state rather than guessing', () => {
    const { totals } = buildInvoiceModel({ ...SINGLE_ITEM, buyerState: null });
    expect(totals.interState).toBe(false);
  });

  it('extracts tax FROM the charged price, since prices are GST-inclusive', () => {
    const { lines } = buildInvoiceModel({ ...SINGLE_ITEM, buyerState: 'Delhi' });
    // 1591 inclusive of 18% -> taxable 1348.31, tax 242.69
    expect(lines[0]!.taxableValue).toBeCloseTo(1348.31, 2);
    expect(lines[0]!.gstAmount).toBeCloseTo(242.69, 2);
    expect(lines[0]!.taxableValue + lines[0]!.gstAmount).toBeCloseTo(1591, 2);
  });
});

describe('buildInvoiceModel — reconciliation', () => {
  it('reconciles a simple paid order to zero delta', () => {
    const { totals } = buildInvoiceModel({ ...SINGLE_ITEM, buyerState: 'Delhi' });
    expect(totals.grandTotal).toBe(1591);
    expect(totals.reconciliationDelta).toBe(0);
  });

  it('reconciles an order with a coupon and a shipping charge', () => {
    const { totals } = buildInvoiceModel({
      items: [
        { productName: 'A', quantity: 2, unitPrice: '500', totalPrice: '1000', gstRate: '18', hsnCode: '9503' },
        { productName: 'B', quantity: 1, unitPrice: '300', totalPrice: '300', gstRate: '12', hsnCode: '9504' },
      ],
      order: {
        subtotal: '1300.00',
        discountAmount: '100.00',
        shippingAmount: '49.00',
        taxAmount: '184.68',
        totalAmount: '1249.00',
      },
      sellerStateCode: '07',
      buyerState: 'Delhi',
    });
    expect(totals.itemsTotal).toBe(1300);
    expect(totals.grandTotal).toBe(1249);
    expect(totals.reconciliationDelta).toBe(0);
  });

  it('surfaces a mismatch instead of hiding it', () => {
    const { totals } = buildInvoiceModel({
      ...SINGLE_ITEM,
      order: { ...SINGLE_ITEM.order, totalAmount: '1491.00' },
      buyerState: 'Delhi',
    });
    expect(totals.reconciliationDelta).toBe(100);
  });

  it('groups multiple GST slabs into separate tax rows', () => {
    const { taxRows } = buildInvoiceModel({
      items: [
        { productName: 'A', quantity: 1, unitPrice: '1000', totalPrice: '1000', gstRate: '18' },
        { productName: 'B', quantity: 1, unitPrice: '500', totalPrice: '500', gstRate: '12' },
        { productName: 'C', quantity: 1, unitPrice: '200', totalPrice: '200', gstRate: '18' },
      ],
      order: { subtotal: '1700', discountAmount: '0', shippingAmount: '0', taxAmount: '0', totalAmount: '1700' },
      sellerStateCode: '07',
      buyerState: 'Delhi',
    });
    expect(taxRows.map((r) => r.gstRate)).toEqual([12, 18]);
    expect(taxRows[1]!.taxableValue).toBeCloseTo(1016.95, 1);
  });

  it('never loses a rupee when halving odd tax into CGST and SGST', () => {
    const { totals } = buildInvoiceModel({
      items: [{ productName: 'A', quantity: 1, unitPrice: '333.33', totalPrice: '333.33', gstRate: '18' }],
      order: { subtotal: '333.33', discountAmount: '0', shippingAmount: '0', taxAmount: '0', totalAmount: '333.33' },
      sellerStateCode: '07',
      buyerState: 'Delhi',
    });
    expect(totals.cgst + totals.sgst).toBeCloseTo(totals.totalTax, 2);
    expect(totals.taxableValue + totals.totalTax).toBeCloseTo(333.33, 2);
  });
});
