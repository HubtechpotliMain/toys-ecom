import { format, parseISO } from 'date-fns';

export function formatCurrency(amount: string | number, currency = 'INR'): string {
  const value = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDate(date: string): string {
  return format(parseISO(date), 'dd MMM yyyy');
}

export function formatDateTime(date: string): string {
  return format(parseISO(date), 'dd MMM yyyy, hh:mm a');
}

export function getStatusColor(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  const map: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    pending: 'secondary',
    confirmed: 'default',
    processing: 'default',
    shipped: 'default',
    delivered: 'default',
    cancelled: 'destructive',
    refunded: 'destructive',
    active: 'default',
    inactive: 'secondary',
    approved: 'default',
    rejected: 'destructive',
  };
  return map[status] ?? 'outline';
}

export function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
