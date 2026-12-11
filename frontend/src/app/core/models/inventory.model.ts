export type StockEntryType =
  | 'OPENING_STOCK'
  | 'PURCHASE_STOCK'
  | 'PRODUCTION_STOCK'
  | 'STOCK_ADJUSTMENT'
  | 'CUSTOMER_RETURN'
  | 'OTHER_ADDITION'
  | 'DAMAGED_STOCK'
  | 'EXPIRED_STOCK'
  | 'WAREHOUSE_TRANSFER';

export type StockEntryStatus = 'DRAFT' | 'POSTED' | 'REVERSED' | 'CANCELLED';

export type StockCountStatus = 'DRAFT' | 'IN_PROGRESS' | 'SUBMITTED' | 'APPROVED' | 'CANCELLED';

export type StockBatchStatus = 'ACTIVE' | 'QUARANTINE' | 'EXPIRED' | 'DEPLETED';

export type StockReportType =
  | 'CURRENT_STOCK'
  | 'SKU_WISE'
  | 'PRODUCT_WISE'
  | 'LOW_STOCK'
  | 'OUT_OF_STOCK'
  | 'MOVEMENT'
  | 'VALUATION'
  | 'DAMAGED'
  | 'EXPIRY'
  | 'STOCK_COUNT_VARIANCE'
  | 'WAREHOUSE_STOCK';

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  isDefault: boolean;
  isActive: boolean;
  _count?: { balances: number; batches: number };
}

export interface StockOverview {
  totalProducts: number;
  totalActiveSkus: number;
  totalOnHandUnits: number;
  reservedStock: number;
  availableStock: number;
  lowStockSkus: number;
  outOfStockSkus: number;
  damagedStock: number;
  expiredStock: number;
  expiredBatchesCount: number;
  expiring30DaysBatchesCount: number;
  totalInventoryValue: number;
  valuationBasis: string;
  warehouse: { id: string; code: string; name: string } | null;
}

export interface SkuStockRow {
  variantId: string;
  productId: string;
  productName: string;
  productCode?: string | null;
  category: { id: string; name: string };
  variantName: string;
  sku: string;
  barcode?: string | null;
  netQuantity?: number | null;
  quantityUnit: string;
  onHandStock: number;
  reservedStock: number;
  availableStock: number;
  damagedStock: number;
  expiredStock: number;
  reorderLevel: number;
  stockTrackingEnabled: boolean;
  batchTrackingEnabled: boolean;
  expiryDateTracking: boolean;
  warehouseLocation?: string | null;
  unitCost: number;
  stockValue: number;
  sellingPrice: number;
  stockStatus: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'UNTRACKED';
  isActive: boolean;
  updatedAt: string;
}

export interface StockEntryItemRecord {
  id: string;
  variantId: string;
  adjustmentMode: 'SET_ACTUAL' | 'DELTA';
  enteredQuantity: number;
  previousQuantity: number;
  quantityChange: number;
  newQuantity: number;
  reason?: string | null;
  notes?: string | null;
  batchNumber?: string | null;
  manufacturingDate?: string | null;
  expiryDate?: string | null;
  unitCost?: number | null;
  variant: {
    id: string;
    name: string;
    sku: string;
    product: { id: string; name: string };
  };
}

export interface StockEntryRecord {
  id: string;
  referenceNumber: string;
  entryType: StockEntryType;
  status: StockEntryStatus;
  entryDate: string;
  warehouseId: string;
  targetWarehouseId?: string | null;
  supplierName?: string | null;
  externalReference?: string | null;
  notes?: string | null;
  createdAt: string;
  postedAt?: string | null;
  reversedAt?: string | null;
  reversalReason?: string | null;
  warehouse: { id: string; code: string; name: string };
  targetWarehouse?: { id: string; code: string; name: string } | null;
  createdBy?: { id: string; username: string; employee?: { firstName: string; lastName: string } } | null;
  postedBy?: { id: string; username: string; employee?: { firstName: string; lastName: string } } | null;
  reversedBy?: { id: string; username: string; employee?: { firstName: string; lastName: string } } | null;
  _count?: { items: number };
  items?: StockEntryItemRecord[];
  movements?: StockMovementRecord[];
}

export interface StockMovementRecord {
  id: string;
  referenceNumber?: string | null;
  variantId: string;
  warehouseId?: string | null;
  batchId?: string | null;
  stockEntryId?: string | null;
  reversedMovementId?: string | null;
  movementType: string;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  balanceAfter: number;
  referenceType?: string | null;
  referenceId?: string | null;
  reason?: string | null;
  notes?: string | null;
  createdAt: string;
  variant?: {
    id: string;
    name: string;
    sku: string;
    product: { id: string; name: string };
  };
  warehouse?: { id: string; code: string; name: string } | null;
  batch?: { id: string; batchNumber: string; expiryDate?: string | null } | null;
  stockEntry?: { id: string; referenceNumber: string; entryType: StockEntryType; status: StockEntryStatus } | null;
  reversedMovement?: { id: string; referenceNumber?: string | null; movementType: string } | null;
  createdBy?: {
    id: string;
    username: string;
    employee?: { firstName: string; lastName: string } | null;
  } | null;
}

export interface StockCountItemRecord {
  id: string;
  variantId: string;
  systemStock: number;
  countedStock: number | null;
  variance: number;
  notes?: string | null;
  variant: {
    id: string;
    name: string;
    sku: string;
    barcode?: string | null;
    product: { id: string; name: string; category: { id: string; name: string } };
  };
}

export interface StockCountRecord {
  id: string;
  countNumber: string;
  title: string;
  warehouseId: string;
  categoryId?: string | null;
  status: StockCountStatus;
  countDate: string;
  notes?: string | null;
  postedStockEntryId?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  warehouse: { id: string; code: string; name: string };
  category?: { id: string; name: string } | null;
  createdBy?: { username: string; employee?: { firstName: string; lastName: string } } | null;
  approvedBy?: { username: string; employee?: { firstName: string; lastName: string } } | null;
  _count?: { items: number };
  items?: StockCountItemRecord[];
}

export interface StockBatchRecord {
  id: string;
  variantId: string;
  warehouseId: string;
  batchNumber: string;
  manufacturingDate?: string | null;
  expiryDate?: string | null;
  bestBeforeDate?: string | null;
  initialQuantity: number;
  onHandQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  damagedQuantity: number;
  expiredQuantity: number;
  status: StockBatchStatus;
  notes?: string | null;
  createdAt: string;
  warehouse: { id: string; code: string; name: string };
  variant: {
    id: string;
    name: string;
    sku: string;
    product: { id: string; name: string };
  };
  movements?: StockMovementRecord[];
}

export interface ParsedStockImportRow {
  rowNumber: number;
  sku: string;
  variantId?: string;
  productName?: string;
  variantName?: string;
  currentStock?: number;
  quantity: number;
  entryType: string;
  normalizedEntryType?: StockEntryType;
  notes?: string;
  batchNumber?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  isValid: boolean;
  errors: string[];
}

export interface StockImportPreviewResponse {
  fileName: string;
  fileFormat: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: ParsedStockImportRow[];
}

export interface StockImportHistoryRow {
  id: string;
  fileName: string;
  fileSize: number;
  fileFormat: string;
  status: string;
  totalRecords: number;
  successRecords: number;
  failedRecords: number;
  stockEntryId?: string | null;
  createdAt: string;
  completedAt?: string | null;
  warehouse?: { id: string; code: string; name: string } | null;
  uploadedBy?: { id: string; username: string } | null;
}

export interface StockReportResponse {
  reportType: StockReportType;
  title: string;
  valuationBasis?: string;
  summary: Record<string, number | string>;
  columns: { key: string; label: string }[];
  rows: Record<string, unknown>[];
}

export interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
