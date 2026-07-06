export function formatCurrency(amount: number | string, currency = 'INR'): string {
  const value = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(value);
}

export function parseMoney(value: string | number): number {
  return typeof value === 'number' ? value : parseFloat(value);
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
