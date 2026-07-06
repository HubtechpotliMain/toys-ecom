import { roundMoney } from './currency';

export interface GstBreakdown {
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  total: number;
}

export function calculateGst(
  amount: number,
  gstRate: number,
  isInterState = false,
): GstBreakdown {
  const taxAmount = roundMoney((amount * gstRate) / 100);

  if (isInterState) {
    return {
      subtotal: amount,
      cgst: 0,
      sgst: 0,
      igst: taxAmount,
      totalTax: taxAmount,
      total: roundMoney(amount + taxAmount),
    };
  }

  const halfTax = roundMoney(taxAmount / 2);
  return {
    subtotal: amount,
    cgst: halfTax,
    sgst: halfTax,
    igst: 0,
    totalTax: taxAmount,
    total: roundMoney(amount + taxAmount),
  };
}

export function calculateOrderTotals(
  items: Array<{ price: number; quantity: number; gstRate: number }>,
  discount = 0,
  shipping = 0,
  isInterState = false,
): GstBreakdown & { discount: number; shipping: number } {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0),
  );
  const discountedSubtotal = roundMoney(Math.max(0, subtotal - discount));
  const gst = calculateGst(discountedSubtotal, 18, isInterState);

  return {
    ...gst,
    subtotal: discountedSubtotal,
    shipping,
    total: roundMoney(gst.total + shipping),
    discount,
  };
}
