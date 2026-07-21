import type { StockBucket } from './stock-movement.types';

export function resolveStockDelta(movementType: string, bucket: StockBucket, quantity: number): number {
  if (['adjustment', 'audit_correction', 'manual_adjustment'].includes(movementType)) {
    return quantity;
  }

  switch (bucket) {
    case 'available':
      if (['receive', 'return', 'transfer_in'].includes(movementType)) return quantity;
      if (['ship', 'sale', 'transfer_out', 'damage'].includes(movementType)) return -quantity;
      return quantity;
    case 'reserved':
      if (movementType === 'reserve') return quantity;
      if (['release', 'ship', 'sale'].includes(movementType)) return -quantity;
      return quantity;
    case 'incoming':
      if (movementType === 'receive') return -quantity;
      return quantity;
    case 'damaged':
      if (movementType === 'damage') return quantity;
      return quantity;
    case 'returned':
      if (movementType === 'return') return quantity;
      return quantity;
    case 'blocked':
    case 'transit':
      if (['transfer_out', 'transfer_in'].includes(movementType)) {
        return movementType === 'transfer_out' ? quantity : -quantity;
      }
      return quantity;
    default:
      return quantity;
  }
}
