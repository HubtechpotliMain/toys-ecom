export const RETURN_STATUSES = [
  'requested',
  'approved',
  'picked_up',
  'received',
  'qc_passed',
  'qc_failed',
  'refunded',
  'rejected',
  'cancelled',
  'exchange_pending',
] as const;

export type ReturnWorkflowStatus = (typeof RETURN_STATUSES)[number];

export const QC_DISPOSITIONS = ['restock', 'damaged', 'discard', 'repair'] as const;
export type QcDisposition = (typeof QC_DISPOSITIONS)[number];

export const RETURN_TRANSITIONS: Record<string, readonly string[]> = {
  requested: ['approved', 'rejected', 'cancelled'],
  approved: ['picked_up', 'received', 'rejected', 'cancelled'],
  picked_up: ['received', 'cancelled'],
  received: ['qc_passed', 'qc_failed'],
  qc_passed: ['refunded', 'exchange_pending'],
  qc_failed: ['refunded', 'rejected'],
  refunded: [],
  rejected: [],
  cancelled: [],
  exchange_pending: ['refunded'],
};

export function canTransitionReturn(from: string, to: string): boolean {
  if (from === to) return true;
  return (RETURN_TRANSITIONS[from] ?? []).includes(to);
}
