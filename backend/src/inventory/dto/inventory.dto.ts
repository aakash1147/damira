import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  InventoryMovementType,
  StockAdjustmentMode,
  StockBatchStatus,
  StockEntryType,
} from '@prisma/client';

const trimValue = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class InventoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = 25;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsEnum(['ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'ZERO_STOCK'])
  stockStatus?: 'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ZERO_STOCK';

  @IsOptional()
  @IsEnum(['productName', 'sku', 'onHandStock', 'availableStock', 'reorderLevel', 'updatedAt'])
  sortBy?: 'productName' | 'sku' | 'onHandStock' | 'availableStock' | 'reorderLevel' | 'updatedAt' = 'productName';

  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'asc';

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeInactive = false;
}

export class StockEntryItemDto {
  @IsString()
  variantId!: string;

  @IsOptional()
  @IsEnum(StockAdjustmentMode)
  adjustmentMode?: StockAdjustmentMode = StockAdjustmentMode.SET_ACTUAL;

  @Type(() => Number)
  @IsInt()
  enteredQuantity!: number;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(180)
  reason?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(80)
  batchNumber?: string;

  @IsOptional()
  @IsDateString()
  manufacturingDate?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsDateString()
  bestBeforeDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCost?: number;
}

export class CreateStockEntryDto {
  @IsEnum(StockEntryType)
  entryType!: StockEntryType;

  @IsOptional()
  @IsDateString()
  entryDate?: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  targetWarehouseId?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(150)
  supplierName?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(100)
  externalReference?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  postImmediately = false;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => StockEntryItemDto)
  items!: StockEntryItemDto[];
}

export class UpdateStockEntryDto {
  @IsOptional()
  @IsEnum(StockEntryType)
  entryType?: StockEntryType;

  @IsOptional()
  @IsDateString()
  entryDate?: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(150)
  supplierName?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(100)
  externalReference?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockEntryItemDto)
  items?: StockEntryItemDto[];
}

export class ReverseStockEntryDto {
  @Transform(trimValue)
  @IsString()
  @MaxLength(250)
  reason!: string;
}

export class StockAdjustmentDto {
  @IsString()
  variantId!: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsEnum(['SET_ACTUAL', 'INCREASE', 'DECREASE', 'MARK_DAMAGED', 'MARK_EXPIRED'])
  method!: 'SET_ACTUAL' | 'INCREASE' | 'DECREASE' | 'MARK_DAMAGED' | 'MARK_EXPIRED';

  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity!: number;

  @Transform(trimValue)
  @IsString()
  @MaxLength(180)
  reason!: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(80)
  batchNumber?: string;

  @IsOptional()
  @IsDateString()
  manufacturingDate?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsDateString()
  bestBeforeDate?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;
}

export class StockMovementQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = 25;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  search?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsEnum(InventoryMovementType)
  movementType?: InventoryMovementType;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  referenceNumber?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;
}

export class CreateStockCountDto {
  @Transform(trimValue)
  @IsString()
  @MaxLength(150)
  title!: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsDateString()
  countDate?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variantIds?: string[];
}

export class StockCountLineInputDto {
  @IsString()
  variantId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  countedStock!: number | null;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(250)
  notes?: string;
}

export class SaveStockCountItemsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockCountLineInputDto)
  items!: StockCountLineInputDto[];

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  submit = false;
}

export class ApproveStockCountDto {
  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateWarehouseDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @MaxLength(40)
  code!: string;

  @Transform(trimValue)
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(250)
  address?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isDefault = false;
}

export class UpdateWarehouseDto {
  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(250)
  address?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isDefault?: boolean;
}

export class WarehouseTransferItemDto {
  @IsString()
  variantId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  batchId?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(250)
  notes?: string;
}

export class WarehouseTransferDto {
  @IsString()
  fromWarehouseId!: string;

  @IsString()
  toWarehouseId!: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => WarehouseTransferItemDto)
  items!: WarehouseTransferItemDto[];
}

export class BatchQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = 25;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsEnum(['ALL', 'EXPIRED', 'EXPIRING_30', 'EXPIRING_60', 'EXPIRING_90', 'ACTIVE'])
  expiryFilter?: 'ALL' | 'EXPIRED' | 'EXPIRING_30' | 'EXPIRING_60' | 'EXPIRING_90' | 'ACTIVE';

  @IsOptional()
  @IsEnum(StockBatchStatus)
  status?: StockBatchStatus;
}

export class UpdateBatchStatusDto {
  @IsEnum(StockBatchStatus)
  status!: StockBatchStatus;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class StockReportQueryDto {
  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(['csv', 'excel'])
  format?: 'csv' | 'excel';
}

export class ConfirmStockImportRowDto {
  @Type(() => Number)
  @IsInt()
  rowNumber!: number;

  @IsOptional()
  @IsString()
  sku!: string;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  variantName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  currentStock?: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity!: number;

  @IsOptional()
  @IsString()
  entryType!: string;

  @IsOptional()
  @IsString()
  normalizedEntryType?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  batchNumber?: string;

  @IsOptional()
  @IsString()
  manufacturingDate?: string;

  @IsOptional()
  @IsString()
  expiryDate?: string;

  @IsBoolean()
  isValid!: boolean;

  @IsArray()
  @IsString({ each: true })
  errors!: string[];
}

export class ConfirmStockImportDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmStockImportRowDto)
  rows!: ConfirmStockImportRowDto[];

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsString()
  fileName!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  fileSize!: number;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;

  @IsOptional()
  @Transform(trimValue)
  @IsString()
  @MaxLength(500)
  notes?: string;
}
