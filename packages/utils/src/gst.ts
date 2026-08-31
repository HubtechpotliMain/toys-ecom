import { roundMoney } from './currency';

export interface GstBreakdown {
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  total: number;
}

/**
 * `amount` is treated as GST-INCLUSIVE — the customer-facing selling price
 * shown on the product page ("₹1499, inclusive of GST"), not a pre-tax base
 * that GST gets added on top of. Tax is extracted FROM that price using the
 * standard reverse-GST formula, so `total` always equals `amount` exactly —
 * what the customer is quoted is what they pay, with `cgst`/`sgst`/`igst`
 * shown only as the invoice's compliance breakup of that same amount.
 *
 * This used to add tax on top of `amount` (making the checkout total exceed
 * the price shown on the product page, e.g. ₹1499 silently becoming
 * ₹1768.82 at 18% GST) despite ProductPricing.tsx's own "Inclusive of GST"
 * label promising otherwise — the standard Indian e-commerce practice
 * (Amazon/Flipkart) is MRP-inclusive pricing with tax broken out for the
 * invoice, never added on top.
 */
export function calculateGst(
  amount: number,
  gstRate: number,
  isInterState = false,
): GstBreakdown {
  const taxAmount = roundMoney(amount - amount / (1 + gstRate / 100));
  const baseAmount = roundMoney(amount - taxAmount);

  if (isInterState) {
    return {
      subtotal: baseAmount,
      cgst: 0,
      sgst: 0,
      igst: taxAmount,
      totalTax: taxAmount,
      total: amount,
    };
  }

  const halfTax = roundMoney(taxAmount / 2);
  return {
    subtotal: baseAmount,
    cgst: halfTax,
    sgst: halfTax,
    igst: 0,
    totalTax: taxAmount,
    total: amount,
  };
}

export function calculateOrderTotals(
  items: Array<{ price: number; quantity: number; gstRate: number }>,
  discount = 0,
  shipping = 0,
  isInterState = false,
): GstBreakdown & { discount: number; shipping: number } {
  // `item.price` is each product's tax-inclusive selling price (what's shown
  // on the product page), so this sum is the cart's displayed subtotal —
  // overridden back onto the result below since calculateGst's own
  // `subtotal` is the ex-tax taxable base, a different number used only for
  // the cgst/sgst/igst breakup.
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0),
  );
  const discountedSubtotal = roundMoney(Math.max(0, subtotal - discount));
  const gst = calculateGst(discountedSubtotal, 18, isInterState);

  return {
    ...gst,
    subtotal: discountedSubtotal,
    shipping,
    // gst.total already equals discountedSubtotal (tax is extracted from it,
    // not added on top) — shipping is the only amount actually added.
    total: roundMoney(gst.total + shipping),
    discount,
  };
}
