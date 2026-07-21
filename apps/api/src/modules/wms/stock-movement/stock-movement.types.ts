export const STOCK_MOVEMENT_TYPES = [
  'receive',
  'reserve',
  'release',
  'ship',
  'return',
  'transfer_out',
  'transfer_in',
  'damage',
  'adjustment',
  'audit_correction',
  'sale',
  'manual_adjustment',
] as const;

export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const STOCK_BUCKETS = [
  'available',
  'reserved',
  'incoming',
  'damaged',
  'returned',
  'blocked',
  'transit',
] as const;

export type StockBucket = (typeof STOCK_BUCKETS)[number];

export interface StockMovementContext {
  variantId: string;
  warehouseId: string;
  movementType: StockMovementType;
  bucket: StockBucket;
  quantity: number;
  referenceType?: string;
  referenceId?: string;
  reason?: string;
  notes?: string;
  createdBy?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface WarehouseStockRow {
  id: string;
  warehouseId: string;
  variantId: string;
  quantity: number;
  reservedQuantity: number;
  incomingQuantity: number;
  damagedQuantity: number;
  returnedQuantity: number;
  blockedQuantity: number;
  transitQuantity: number;
  version: number;
}

export const BUCKET_COLUMN_MAP: Record<StockBucket, keyof WarehouseStockRow> = {
  available: 'quantity',
  reserved: 'reservedQuantity',
  incoming: 'incomingQuantity',
  damaged: 'damagedQuantity',
  returned: 'returnedQuantity',
  blocked: 'blockedQuantity',
  transit: 'transitQuantity',
};

export const ADJUSTMENT_REASONS = [
  'damage',
  'lost',
  'expired',
  'audit',
  'theft',
  'manual',
  'supplier_error',
  'discard',
  'repair',
] as const;

export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

export const WAREHOUSE_TYPES = [
  'retail',
  'fulfillment',
  'returns',
  'dark_store',
  'distribution_center',
] as const;

export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];
