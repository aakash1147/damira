export type OrderStatus =
  | 'DRAFT'
  | 'NEW'
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'PACKED'
  | 'DISPATCHED'
  | 'SHIPPED'
  | 'PARTIALLY_DELIVERED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURN_REQUESTED'
  | 'PARTIALLY_RETURNED'
  | 'RETURNED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type OrderType =
  | 'RETAIL'
  | 'WHOLESALE'
  | 'WHOLESALE_BULK'
  | 'BULK'
  | 'CORPORATE'
  | 'SAMPLE'
  | 'REPLACEMENT'
  | 'MARKETPLACE'
  | 'WEBSITE'
  | 'MANUAL';

export type PaymentStatus =
  | 'UNPAID'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type PaymentMethod =
  | 'CASH'
  | 'UPI'
  | 'BANK_TRANSFER'
  | 'CARD'
  | 'COD'
  | 'PAYMENT_GATEWAY'
  | 'CREDIT'
  | 'OTHER';

export interface OrderDashboardSummary {
  totalOrders: number;
  todayOrders: number;
  newOrders: number;
  pendingOrders: number;
  processingOrders: number;
  packedOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  refundedOrders: number;
  totalOrderValue: number;
  paymentsReceived: number;
  outstandingPayments: number;
  grossProfit: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId?: string | null;
  variantId: string;
  productNameSnapshot?: string | null;
  skuSnapshot?: string | null;
  variantNameSnapshot?: string | null;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  taxRate: number;
  taxAmount: number;
  discount: number;
  totalPrice: number;
  totalCost: number;
  netPrice: number;
  notes?: string;
  variant: {
    id: string;
    name: string;
    sku: string;
    weightGrams?: number;
    weightUnit?: string;
    sellingPrice?: number;
    product: {
      id: string;
      name: string;
    };
  };
}

export interface OrderPayment {
  id: string;
  orderId: string;
  paymentMethod: PaymentMethod;
  amount: number;
  transactionRef?: string;
  gatewayFee: number;
  isCod: boolean;
  isRemitted: boolean;
  remittedAt?: string;
  notes?: string;
  receivedAt: string;
  recordedBy?: {
    username: string;
    employee?: {
      firstName: string;
      lastName: string;
    };
  };
}

export interface OrderStatusHistory {
  id: string;
  orderId: string;
  fromStatus?: OrderStatus;
  toStatus: OrderStatus;
  reason?: string;
  notes?: string;
  createdAt: string;
  changedBy?: {
    username: string;
    employee?: {
      firstName: string;
      lastName: string;
    };
  };
}

export interface OrderRefund {
  id: string;
  refundNumber: string;
  orderId: string;
  amount: number;
  refundMethod: PaymentMethod;
  refundRef?: string | null;
  reason: string;
  notes?: string | null;
  refundedAt: string;
  recordedBy?: {
    username: string;
    employee?: {
      firstName: string;
      lastName: string;
    };
  };
}

export interface OrderInvoiceItemSnapshot {
  productId: string;
  productName: string;
  variantName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface OrderInvoice {
  id: string;
  invoiceNumber: string;
  orderId: string;
  invoiceDate: string;
  customerNameSnapshot: string;
  customerEmailSnapshot?: string | null;
  customerMobileSnapshot?: string | null;
  billingAddressSnapshot?: OrderAddressSnapshot | null;
  shippingAddressSnapshot?: OrderAddressSnapshot | null;
  itemsSnapshot: OrderInvoiceItemSnapshot[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  grandTotal: number;
  notes?: string | null;
}

export interface OrderAddressSnapshot {
  id?: string;
  addressLabel?: string;
  addressType?: string | null;
  contactPersonName?: string | null;
  contactMobile?: string | null;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  countryName?: string | null;
  stateName?: string | null;
  cityName?: string | null;
  postalCode?: string | null;
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  externalOrderId?: string;
  customerId: string;
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  orderDate: string;
  dueDate?: string;
  grossAmount: number;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  packagingCost: number;
  productCost: number;
  hasReliableCost?: boolean;
  refundAmount?: number;
  netAmount: number;
  amountPaid: number;
  balanceDue: number;
  grossProfit: number;
  profitMarginPct: number;
  totalUnits: number;
  billingAddressSnapshot?: OrderAddressSnapshot | null;
  shippingAddressSnapshot?: OrderAddressSnapshot | null;
  courierName?: string;
  trackingNumber?: string;
  customerNotes?: string;
  internalNotes?: string;
  customer: {
    id: string;
    customerCode: string;
    firstName: string;
    lastName: string;
    mobile: string;
    email?: string;
    companyName?: string;
    customerType: {
      name: string;
      code: string;
    };
  };
  channel: {
    id: string;
    name: string;
    code: string;
  };
  deliveryAddress?: {
    id: string;
    addressLine1: string;
    postalCode: string;
    city?: { name: string };
    state?: { name: string; code: string };
  };
  items: OrderItem[];
  payments: OrderPayment[];
}

export interface OrderDetail extends OrderListItem {
  billingAddress?: {
    id: string;
    addressLine1: string;
    postalCode: string;
    city?: { name: string };
    state?: { name: string; code: string };
  };
  statusHistory: OrderStatusHistory[];
  refunds?: OrderRefund[];
  invoice?: OrderInvoice | null;
  returns: {
    id: string;
    returnNumber: string;
    reason: string;
    refundAmount: number;
    status: string;
    notes?: string | null;
    createdAt: string;
  }[];
  salesEmployee?: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
  } | null;
  createdBy?: {
    username: string;
    employee?: {
      firstName: string;
      lastName: string;
    };
  };
}

export interface CreateOrderPayload {
  customerId?: string;
  newCustomer?: {
    firstName: string;
    lastName: string;
    mobile: string;
    email?: string;
    companyName?: string;
    gstin?: string;
    customerTypeId?: string;
    address?: {
      addressLine1?: string;
      stateId?: string;
      cityId?: string;
      postalCode?: string;
      contactPersonName?: string;
      contactPhone?: string;
    };
  };
  deliveryAddressId?: string;
  billingAddressId?: string;
  orderSpecificAddress?: {
    addressLine1?: string;
    addressLine2?: string;
    stateId?: string;
    cityId?: string;
    postalCode?: string;
    contactPersonName?: string;
    contactPhone?: string;
  };
  channelCode: string;
  orderType?: OrderType;
  initialStatus?: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  externalOrderId?: string;
  salesEmployeeId?: string;
  items: {
    variantId: string;
    quantity: number;
    unitPrice?: number;
    discount?: number;
    notes?: string;
  }[];
  orderDiscount?: number;
  shippingCost?: number;
  packagingCost?: number;
  advancePaid?: number;
  paymentTransactionRef?: string;
  dueDate?: string;
  customerNotes?: string;
  internalNotes?: string;
}

export interface OrderCatalogVariant {
  id: string;
  name: string;
  sku: string;
  sellingPrice: number;
  wholesalePrice: number;
  taxRate: number;
  taxInclusive: boolean;
}

export interface SalesChannelOption {
  code: string;
  name: string;
}

export interface CustomerOrderHistoryResponse {
  customer: {
    id: string;
    customerCode: string;
    fullName: string;
    mobile: string;
    email?: string;
    companyName?: string;
    customerType: string;
  };
  analytics: {
    lifetimeValue: number;
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    returnedOrders: number;
    totalPurchaseValue: number;
    totalAmountPaid: number;
    outstandingAmount: number;
    refundedAmount: number;
    averageOrderValue: number;
    lastOrderDate?: string;
  };
  topPurchasedProducts: {
    name: string;
    sku: string;
    units: number;
    revenue: number;
  }[];
  orders: OrderListItem[];
}
