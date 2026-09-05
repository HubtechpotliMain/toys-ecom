/** Money helpers. The API sends amounts as decimal strings ("1499.00"). */

export function parseMoney(value: string | number | null | undefined): number {
  if (value == null) return 0;
  const n = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const inrFormatterPaise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

/** ₹1,499 (whole rupees) or ₹1,499.50 when paise are present. */
export function formatMoney(value: string | number | null | undefined): string {
  const n = parseMoney(value);
  const hasPaise = Math.abs(n - Math.round(n)) > 0.004;
  try {
    return (hasPaise ? inrFormatterPaise : inrFormatter).format(n);
  } catch {
    return `₹${hasPaise ? n.toFixed(2) : Math.round(n)}`;
  }
}

export function discountPercent(sellingPrice: string | number, compareAt: string | number | null | undefined): number | null {
  const sell = parseMoney(sellingPrice);
  const mrp = parseMoney(compareAt);
  if (!mrp || mrp <= sell) return null;
  return Math.round(((mrp - sell) / mrp) * 100);
}
