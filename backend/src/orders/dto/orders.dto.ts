import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsArray,
  ValidateNested,
  Min,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderStatus, OrderType, PaymentStatus, PaymentMethod } from '@prisma/client';

export class OrderItemDto {
  @ApiProperty({ description: 'Product Variant ID (SKU UUID)' })
  @IsString()
  variantId: string;

  @ApiProperty({ description: 'Order quantity', example: 2 })
  @IsNumber()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({ description: 'Custom unit selling price if overriding catalog' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional({ description: 'Line-level discount amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @ApiPropertyOptional({ description: 'Item notes' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class InlineCustomerAddressDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressLine1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressLine2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postalCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPersonName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;
}

export class InlineCustomerCreateDto {
  @ApiProperty({ description: 'Customer first name' })
  @IsString()
  firstName: string;

  @ApiProperty({ description: 'Customer last name' })
  @IsString()
  lastName: string;

  @ApiProperty({ description: 'Customer 10-digit mobile number' })
  @IsString()
  mobile: string;

  @ApiPropertyOptional({ description: 'Customer email address' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ description: 'Company name for wholesale/bulk' })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional({ description: 'Customer GSTIN' })
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional({ description: 'Customer Type ID' })
  @IsOptional()
  @IsString()
  customerTypeId?: string;

  @ApiPropertyOptional({ description: 'Primary address' })
  @IsOptional()
  @ValidateNested()
  @Type(() => InlineCustomerAddressDto)
  address?: InlineCustomerAddressDto;
}

export class CreateOrderDto {
  @ApiPropertyOptional({ description: 'Existing customer ID (mandatory if newCustomer is not provided)' })
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional({ description: 'Inline customer creation if new customer' })
  @IsOptional()
  @ValidateNested()
  @Type(() => InlineCustomerCreateDto)
  newCustomer?: InlineCustomerCreateDto;

  @ApiPropertyOptional({ description: 'Saved delivery address ID' })
  @IsOptional()
  @IsString()
  deliveryAddressId?: string;

  @ApiPropertyOptional({ description: 'Saved billing address ID' })
  @IsOptional()
  @IsString()
  billingAddressId?: string;

  @ApiPropertyOptional({ description: 'Custom order-specific shipping address' })
  @IsOptional()
  @ValidateNested()
  @Type(() => InlineCustomerAddressDto)
  orderSpecificAddress?: InlineCustomerAddressDto;

  @ApiProperty({ description: 'Sales Channel Code or ID (WEBSITE, AMAZON, FLIPKART, MEESHO, INSTAGRAM, WHATSAPP, OFFLINE, BULK)' })
  @IsString()
  channelCode: string;

  @ApiPropertyOptional({ enum: OrderType, default: OrderType.RETAIL })
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({ enum: OrderStatus, default: OrderStatus.CONFIRMED })
  @IsOptional()
  @IsEnum(OrderStatus)
  initialStatus?: OrderStatus;

  @ApiPropertyOptional({ enum: PaymentMethod, default: PaymentMethod.COD })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ enum: PaymentStatus, default: PaymentStatus.UNPAID })
  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @ApiPropertyOptional({ description: 'External marketplace order ID' })
  @IsOptional()
  @IsString()
  externalOrderId?: string;

  @ApiPropertyOptional({ description: 'Assigned sales employee ID' })
  @IsOptional()
  @IsString()
  salesEmployeeId?: string;

  @ApiPropertyOptional({ description: 'Custom order date (ISO string)' })
  @IsOptional()
  @IsString()
  orderDate?: string;

  @ApiPropertyOptional({ description: 'Import batch ID when created from bulk import' })
  @IsOptional()
  @IsString()
  importBatchId?: string;

  @ApiProperty({ description: 'Array of SKU items ordered', type: [OrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @ApiPropertyOptional({ description: 'Order-level discount amount', default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  orderDiscount?: number;

  @ApiPropertyOptional({ description: 'Shipping charge collected from customer', default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingCost?: number;

  @ApiPropertyOptional({ description: 'Packaging cost', default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagingCost?: number;

  @ApiPropertyOptional({ description: 'Advance payment recorded at order creation', default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  advancePaid?: number;

  @ApiPropertyOptional({ description: 'Payment reference or transaction ID' })
  @IsOptional()
  @IsString()
  paymentTransactionRef?: string;

  @ApiPropertyOptional({ description: 'Payment due date for bulk/credit orders' })
  @IsOptional()
  @IsString()
  dueDate?: string;

  @ApiPropertyOptional({ description: 'Customer notes / instructions' })
  @IsOptional()
  @IsString()
  customerNotes?: string;

  @ApiPropertyOptional({ description: 'Internal staff notes' })
  @IsOptional()
  @IsString()
  internalNotes?: string;
}

export class QueryOrdersDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number = 20;

  @ApiPropertyOptional({ description: 'Search by Order ID, external ID, customer name, mobile, or SKU' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @ApiPropertyOptional({ enum: PaymentStatus })
  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @ApiPropertyOptional({ enum: OrderType })
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({ description: 'Filter by channel code' })
  @IsOptional()
  @IsString()
  channelCode?: string;

  @ApiPropertyOptional({ description: 'Filter by specific customer ID' })
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional({ description: 'Filter by state ID' })
  @IsOptional()
  @IsString()
  stateId?: string;

  @ApiPropertyOptional({ description: 'Filter by start date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Filter by end date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ default: 'orderDate' })
  @IsOptional()
  @IsString()
  sortBy?: string = 'orderDate';

  @ApiPropertyOptional({ default: 'desc' })
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  status: OrderStatus;

  @ApiPropertyOptional({ description: 'Reason for status update' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Courier partner name' })
  @IsOptional()
  @IsString()
  courierName?: string;

  @ApiPropertyOptional({ description: 'Consignment / tracking number' })
  @IsOptional()
  @IsString()
  trackingNumber?: string;

  @ApiPropertyOptional({ description: 'Shipping method' })
  @IsOptional()
  @IsString()
  shippingMethod?: string;

  @ApiPropertyOptional({ description: 'Status update notes' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RecordOrderPaymentDto {
  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ApiProperty({ description: 'Amount received in this payment transaction', example: 1500 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ description: 'Transaction / UTR / Reference number' })
  @IsOptional()
  @IsString()
  transactionRef?: string;

  @ApiPropertyOptional({ description: 'Payment gateway fee or processing fee deduction', default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gatewayFee?: number;

  @ApiPropertyOptional({ description: 'Is COD payment collected', default: false })
  @IsOptional()
  @IsBoolean()
  isCod?: boolean;

  @ApiPropertyOptional({ description: 'Has the courier remitted the COD money', default: false })
  @IsOptional()
  @IsBoolean()
  isRemitted?: boolean;

  @ApiPropertyOptional({ description: 'Payment notes' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateOrderReturnDto {
  @ApiProperty({ description: 'Reason for return' })
  @IsString()
  reason: string;

  @ApiProperty({ description: 'Refund amount approved for return', example: 1200 })
  @IsNumber()
  @Min(0)
  refundAmount: number;

  @ApiPropertyOptional({ description: 'Return notes' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RecordOrderRefundDto {
  @ApiProperty({ description: 'Refund amount', example: 500 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ enum: PaymentMethod, default: PaymentMethod.BANK_TRANSFER })
  @IsEnum(PaymentMethod)
  refundMethod: PaymentMethod;

  @ApiPropertyOptional({ description: 'Refund transaction / UTR reference' })
  @IsOptional()
  @IsString()
  refundRef?: string;

  @ApiProperty({ description: 'Reason for refund' })
  @IsString()
  reason: string;

  @ApiPropertyOptional({ description: 'Additional refund notes' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class GenerateInvoiceDto {
  @ApiPropertyOptional({ description: 'Optional invoice notes / terms' })
  @IsOptional()
  @IsString()
  notes?: string;
}
