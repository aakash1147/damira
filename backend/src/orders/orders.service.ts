import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  CreateOrderDto,
  QueryOrdersDto,
  UpdateOrderStatusDto,
  RecordOrderPaymentDto,
  CreateOrderReturnDto,
  RecordOrderRefundDto,
  GenerateInvoiceDto,
} from './dto/orders.dto';
import {
  OrderStatus,
  OrderType,
  PaymentStatus,
  PaymentMethod,
  Prisma,
} from '@prisma/client';
import * as ExcelJS from 'exceljs';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  /**
   * Generate next sequential Order Number (e.g. ORD-2026-003174)
   */
  private async generateOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.order.count();
    return `ORD-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  /**
   * Helper: Match or create customer with deduplication logic
   */
  private async resolveCustomer(dto: CreateOrderDto, userId?: string, tx?: Prisma.TransactionClient): Promise<string> {
    const db = tx || this.prisma;

    if (dto.customerId) {
      const existing = await db.customer.findUnique({
        where: { id: dto.customerId },
        select: { id: true, isDeleted: true },
      });
      if (!existing || existing.isDeleted) {
        throw new NotFoundException(`Customer with ID ${dto.customerId} not found or deleted.`);
      }
      return existing.id;
    }

    if (!dto.newCustomer) {
      throw new BadRequestException('Either customerId or newCustomer object must be provided.');
    }

    const { mobile, email, firstName, lastName, companyName, gstin, customerTypeId, address } = dto.newCustomer;
    const cleanMobile = mobile.trim();
    const cleanEmail = email?.trim().toLowerCase();

    // Deduplication check: Match by mobile or email
    const matchConditions: Prisma.CustomerWhereInput[] = [{ mobile: cleanMobile }];
    if (cleanEmail) {
      matchConditions.push({ email: cleanEmail });
    }

    const existingMatch = await db.customer.findFirst({
      where: {
        isDeleted: false,
        OR: matchConditions,
      },
      select: { id: true, customerCode: true, firstName: true, lastName: true },
    });

    if (existingMatch) {
      this.logger.log(`Customer deduplication matched existing customer ${existingMatch.customerCode} (${existingMatch.firstName} ${existingMatch.lastName})`);
      return existingMatch.id;
    }

    // Resolve Customer Type (default to RETAIL if not specified)
    let typeId = customerTypeId;
    if (!typeId) {
      const defaultType = await db.customerType.findFirst({
        where: { code: 'RETAIL' },
        select: { id: true },
      });
      typeId = defaultType?.id || (await db.customerType.findFirst({ select: { id: true } }))?.id;
    }

    if (!typeId) {
      throw new BadRequestException('No valid customer type configured in system.');
    }

    // Generate unique Customer Code
    const count = await db.customer.count();
    const customerCode = `DAM-CUST-${String(count + 1).padStart(5, '0')}`;

    // Create new customer
    const newCust = await db.customer.create({
      data: {
        customerCode,
        customerTypeId: typeId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        companyName: companyName?.trim() || null,
        email: cleanEmail || null,
        mobile: cleanMobile,
        gstin: gstin?.trim() || null,
        source: dto.channelCode || 'MANUAL_OMS',
        createdById: userId,
      },
    });

    // If initial address provided, create it as default shipping & billing
    if (address && (address.addressLine1 || address.cityId || address.postalCode)) {
      const addressType = await db.addressType.findFirst({ select: { id: true } });
      const country = await db.country.findFirst({ select: { id: true } });
      const defaultState = address.stateId || (await db.state.findFirst({ select: { id: true } }))?.id;
      const defaultCity = address.cityId || (await db.city.findFirst({ select: { id: true } }))?.id;

      if (addressType && country && defaultState && defaultCity) {
        await db.customerAddress.create({
          data: {
            customerId: newCust.id,
            addressTypeId: addressType.id,
            addressLabel: 'Default Delivery Address',
            contactPersonName: address.contactPersonName || `${firstName} ${lastName}`,
            contactMobile: address.contactPhone || cleanMobile,
            addressLine1: address.addressLine1 || 'Main Street',
            addressLine2: address.addressLine2 || null,
            countryId: country.id,
            stateId: defaultState,
            cityId: defaultCity,
            postalCode: address.postalCode || '110001',
            isDefaultShipping: true,
            isDefaultBilling: true,
          },
        });
      }
    }

    return newCust.id;
  }

  private async buildAddressSnapshot(tx: Prisma.TransactionClient, addressId: string | null) {
    if (!addressId) return null;
    const addr = await tx.customerAddress.findUnique({
      where: { id: addressId },
      include: { country: true, state: true, city: true, addressType: true },
    });
    if (!addr) return null;
    return {
      countryId: addr.countryId,
      stateId: addr.stateId,
      cityId: addr.cityId,
      postalCode: addr.postalCode,
      snapshot: {
        id: addr.id,
        addressLabel: addr.addressLabel,
        addressType: addr.addressType?.name || null,
        contactPersonName: addr.contactPersonName,
        contactMobile: addr.contactMobile,
        addressLine1: addr.addressLine1,
        addressLine2: addr.addressLine2,
        landmark: addr.landmark,
        countryId: addr.countryId,
        countryName: addr.country?.name || null,
        stateId: addr.stateId,
        stateName: addr.state?.name || null,
        stateCode: addr.state?.code || null,
        cityId: addr.cityId,
        cityName: addr.city?.name || null,
        district: addr.district,
        postalCode: addr.postalCode,
      },
    };
  }

  /**
   * 1. GET /orders/dashboard - High-level executive KPI metrics
   */
  async getDashboardSummary() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalOrders,
      todayOrders,
      confirmedOrders,
      processingOrders,
      packedOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      returnedOrders,
      financialAgg,
      paymentsAgg,
    ] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.count({ where: { orderDate: { gte: today } } }),
      this.prisma.order.count({ where: { status: OrderStatus.CONFIRMED } }),
      this.prisma.order.count({ where: { status: OrderStatus.PROCESSING } }),
      this.prisma.order.count({ where: { status: OrderStatus.PACKED } }),
      this.prisma.order.count({ where: { status: OrderStatus.SHIPPED } }),
      this.prisma.order.count({ where: { status: OrderStatus.DELIVERED } }),
      this.prisma.order.count({ where: { status: OrderStatus.CANCELLED } }),
      this.prisma.order.count({ where: { status: { in: [OrderStatus.RETURNED, OrderStatus.RETURN_REQUESTED] } } }),
      this.prisma.order.aggregate({
        where: { status: { not: OrderStatus.CANCELLED } },
        _sum: {
          netAmount: true,
          amountPaid: true,
          balanceDue: true,
          grossProfit: true,
        },
      }),
      this.prisma.orderPayment.aggregate({
        _sum: { amount: true },
      }),
    ]);

    const totalOrderValue = financialAgg._sum.netAmount || 0;
    const recordedPayments = paymentsAgg._sum.amount || financialAgg._sum.amountPaid || 0;
    const outstandingPayments = Math.max(0, totalOrderValue - recordedPayments);

    return {
      totalOrders,
      todayOrders,
      newOrders: confirmedOrders,
      pendingOrders: confirmedOrders,
      processingOrders,
      packedOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      returnedOrders,
      refundedOrders: await this.prisma.order.count({ where: { status: OrderStatus.REFUNDED } }),
      totalOrderValue,
      paymentsReceived: recordedPayments,
      outstandingPayments,
      grossProfit: financialAgg._sum.grossProfit || 0,
    };
  }

  /**
   * 2. GET /orders - List orders with search, filters, pagination
   */
  async findAll(query: QueryOrdersDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {};

    if (query.status) where.status = query.status;
    if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
    if (query.orderType) where.orderType = query.orderType;
    if (query.customerId) where.customerId = query.customerId;

    if (query.channelCode) {
      where.channel = { code: query.channelCode };
    }

    if (query.stateId) {
      where.OR = [
        ...(where.OR || []),
        { shippingStateId: query.stateId },
        { deliveryAddress: { stateId: query.stateId } },
      ];
    }

    if (query.startDate || query.endDate) {
      where.orderDate = {};
      if (query.startDate) where.orderDate.gte = new Date(query.startDate);
      if (query.endDate) {
        const end = new Date(query.endDate);
        end.setHours(23, 59, 59, 999);
        where.orderDate.lte = end;
      }
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { orderNumber: { contains: term } },
        { externalOrderId: { contains: term } },
        { customer: { firstName: { contains: term } } },
        { customer: { lastName: { contains: term } } },
        { customer: { mobile: { contains: term } } },
        { customer: { email: { contains: term } } },
        { items: { some: { variant: { sku: { contains: term } } } } },
        { items: { some: { variant: { name: { contains: term } } } } },
      ];
    }

    const orderBy: Prisma.OrderOrderByWithRelationInput = {};
    if (query.sortBy === 'netAmount') {
      orderBy.netAmount = query.sortOrder || 'desc';
    } else if (query.sortBy === 'customer') {
      orderBy.customer = { firstName: query.sortOrder || 'asc' };
    } else {
      orderBy.orderDate = query.sortOrder || 'desc';
    }

    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          customer: {
            select: {
              id: true,
              customerCode: true,
              firstName: true,
              lastName: true,
              mobile: true,
              email: true,
              companyName: true,
              customerType: { select: { name: true, code: true } },
            },
          },
          channel: { select: { id: true, name: true, code: true } },
          deliveryAddress: {
            select: {
              id: true,
              addressLine1: true,
              postalCode: true,
              city: { select: { name: true } },
              state: { select: { name: true, code: true } },
            },
          },
          items: {
            include: {
              variant: {
                select: {
                  id: true,
                  name: true,
                  sku: true,
                  weightGrams: true,
                  product: { select: { name: true } },
                },
              },
            },
          },
          payments: {
            select: { id: true, amount: true, paymentMethod: true, receivedAt: true },
          },
        },
      }),
    ]);

    return {
      data: orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 3. GET /orders/:id - Detailed order view
   */
  async findById(id: string, tx?: Prisma.TransactionClient) {
    const db = tx || this.prisma;
    const order = await db.order.findUnique({
      where: { id },
      include: {
        customer: {
          include: {
            customerType: true,
            addresses: {
              where: { isDeleted: false },
              include: { state: true, city: true },
            },
          },
        },
        channel: true,
        salesEmployee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        },
        shippingCountry: true,
        shippingState: true,
        shippingCity: true,
        deliveryAddress: { include: { state: true, city: true } },
        billingAddress: { include: { state: true, city: true } },
        items: {
          include: {
            variant: {
              include: {
                product: { select: { id: true, name: true, category: true } },
              },
            },
          },
        },
        payments: {
          orderBy: { receivedAt: 'desc' },
          include: { recordedBy: { select: { username: true, employee: { select: { firstName: true, lastName: true } } } } },
        },
        refunds: {
          orderBy: { refundedAt: 'desc' },
          include: { recordedBy: { select: { username: true, employee: { select: { firstName: true, lastName: true } } } } },
        },
        invoice: true,
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          include: { changedBy: { select: { username: true, employee: { select: { firstName: true, lastName: true } } } } },
        },
        returns: {
          include: { processedBy: { select: { username: true } } },
        },
        createdBy: {
          select: { username: true, employee: { select: { firstName: true, lastName: true } } },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found.`);
    }

    return order;
  }

  /**
   * 4. POST /orders - Create new order (Retail, Bulk, Marketplace, Manual)
   * ACID Transaction handling commercial order items, address resolution, payment ledger
   */
  async create(dto: CreateOrderDto, userId?: string) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Order must contain at least one product item.');
    }

    const createdOrderId = await this.prisma.$transaction(
      async (tx) => {
        // 1. Resolve Customer ID (deduplicating by mobile/email)
        const customerId = await this.resolveCustomer(dto, userId, tx);

        // 2. Resolve Sales Channel
        const channel = await tx.salesChannel.findFirst({
          where: {
            OR: [{ code: dto.channelCode }, { id: dto.channelCode }],
          },
        });
        if (!channel) {
          throw new BadRequestException(`Sales Channel ${dto.channelCode} not found.`);
        }

        const cleanExternalOrderId = dto.externalOrderId?.trim() || null;
        if (cleanExternalOrderId) {
          const duplicateExternal = await tx.order.findFirst({
            where: {
              channelId: channel.id,
              externalOrderId: cleanExternalOrderId,
            },
            select: { id: true, orderNumber: true },
          });
          if (duplicateExternal) {
            throw new ConflictException(
              `Duplicate order: External Order ID ${cleanExternalOrderId} already exists for channel ${channel.code} (${duplicateExternal.orderNumber}).`,
            );
          }
        }

        if (dto.salesEmployeeId) {
          const emp = await tx.employee.findUnique({
            where: { id: dto.salesEmployeeId },
            select: { id: true, isDeleted: true },
          });
          if (!emp || emp.isDeleted) {
            throw new BadRequestException(`Sales employee ${dto.salesEmployeeId} not found.`);
          }
        }

        // 3. Resolve Addresses & Build Immutable Snapshots
        let deliveryAddressId = dto.deliveryAddressId || null;
        let billingAddressId = dto.billingAddressId || null;

        if (dto.orderSpecificAddress && dto.orderSpecificAddress.addressLine1) {
          const addressType = await tx.addressType.findFirst({ select: { id: true } });
          const country = await tx.country.findFirst({ select: { id: true } });
          const defaultState = dto.orderSpecificAddress.stateId || (await tx.state.findFirst({ select: { id: true } }))?.id;
          const defaultCity = dto.orderSpecificAddress.cityId || (await tx.city.findFirst({ select: { id: true } }))?.id;

          if (addressType && country && defaultState && defaultCity) {
            const newAddr = await tx.customerAddress.create({
              data: {
                customerId,
                addressTypeId: addressType.id,
                addressLabel: 'Order Specific Address',
                contactPersonName: dto.orderSpecificAddress.contactPersonName || 'Customer',
                contactMobile: dto.orderSpecificAddress.contactPhone || '',
                addressLine1: dto.orderSpecificAddress.addressLine1,
                addressLine2: dto.orderSpecificAddress.addressLine2 || null,
                countryId: country.id,
                stateId: defaultState,
                cityId: defaultCity,
                postalCode: dto.orderSpecificAddress.postalCode || '110001',
                isDefaultShipping: false,
                isDefaultBilling: false,
              },
            });
            deliveryAddressId = newAddr.id;
            if (!billingAddressId) billingAddressId = newAddr.id;
          }
        } else if (!deliveryAddressId) {
          const defaultAddr = await tx.customerAddress.findFirst({
            where: { customerId, isDeleted: false, isDefaultShipping: true },
            select: { id: true },
          });
          deliveryAddressId = defaultAddr?.id || null;
        }

        if (!billingAddressId) {
          const defaultBilling = await tx.customerAddress.findFirst({
            where: { customerId, isDeleted: false, isDefaultBilling: true },
            select: { id: true },
          });
          billingAddressId = defaultBilling?.id || deliveryAddressId;
        }

        const shippingInfo = await this.buildAddressSnapshot(tx, deliveryAddressId);
        const billingInfo = await this.buildAddressSnapshot(tx, billingAddressId);

        // 4. Fetch variants and compute line items and commercial pricing
        let grossAmount = 0;
        let totalProductCost = 0;
        let totalUnits = 0;
        let taxAmount = 0;
        let allItemsHaveReliableCost = true;

        const preparedItems: any[] = [];
        const isWholesale =
          dto.orderType === OrderType.WHOLESALE ||
          dto.orderType === OrderType.WHOLESALE_BULK ||
          dto.orderType === OrderType.BULK;

        for (const item of dto.items) {
          const variant = await tx.productVariant.findUnique({
            where: { id: item.variantId },
            include: { product: true },
          });

          if (!variant || !variant.isActive) {
            throw new BadRequestException(`Product variant SKU ${item.variantId} not found or inactive.`);
          }

          const defaultPrice =
            isWholesale && variant.wholesalePrice > 0
              ? variant.wholesalePrice
              : variant.sellingPrice;
          const unitPrice = item.unitPrice !== undefined ? item.unitPrice : defaultPrice;
          const unitCost =
            (variant.costPrice || 0) +
            (variant.manufacturingCost || 0) +
            (variant.packagingCost || 0) +
            (variant.labelCost || 0) +
            (variant.otherCosts || 0);
          if (unitCost <= 0) {
            allItemsHaveReliableCost = false;
          }
          const discount = item.discount || 0;
          const baseLineTotal = Math.max(0, unitPrice * item.quantity - discount);
          const lineCost = unitCost * item.quantity;
          const taxRate = variant.taxRate ?? 0;
          const taxInclusive = variant.taxInclusive ?? false;
          const lineTax =
            taxRate <= 0
              ? 0
              : taxInclusive
                ? (baseLineTotal * taxRate) / (100 + taxRate)
                : (baseLineTotal * taxRate) / 100;
          const linePayable = taxInclusive ? baseLineTotal : baseLineTotal + lineTax;

          grossAmount += linePayable + discount;
          totalProductCost += lineCost;
          totalUnits += item.quantity;
          taxAmount += lineTax;

          preparedItems.push({
            productId: variant.productId,
            variantId: variant.id,
            productNameSnapshot: variant.product.name,
            skuSnapshot: variant.sku,
            variantNameSnapshot: variant.name,
            quantity: item.quantity,
            unitPrice,
            unitCost,
            taxRate,
            taxAmount: Math.round(lineTax * 100) / 100,
            discount,
            totalPrice: unitPrice * item.quantity,
            totalCost: lineCost,
            netPrice: Math.round(linePayable * 100) / 100,
            notes: item.notes || null,
          });
        }

        // 5. Compute order-level totals (profit computed only when reliable cost exists)
        const itemDiscountSum = preparedItems.reduce((s, it) => s + (it.discount || 0), 0);
        const orderDiscount = dto.orderDiscount || 0;
        const shippingCost = dto.shippingCost || 0;
        const packagingCost = dto.packagingCost || 0;
        const netAmount = Math.max(0, grossAmount - itemDiscountSum - orderDiscount + shippingCost);
        const roundedTax = Math.round(taxAmount * 100) / 100;
        const hasReliableCost = allItemsHaveReliableCost && preparedItems.length > 0;
        const allocatedCost = packagingCost;
        const exTaxProductRevenue = Math.max(0, netAmount - roundedTax - shippingCost);
        const grossProfit = hasReliableCost
          ? Math.round((exTaxProductRevenue - totalProductCost - allocatedCost) * 100) / 100
          : 0;
        const profitMarginPct =
          hasReliableCost && exTaxProductRevenue > 0
            ? Math.round((grossProfit / exTaxProductRevenue) * 1000) / 10
            : 0;

        // 6. Payment handling
        const advancePaid = dto.advancePaid || 0;
        const balanceDue = Math.max(0, netAmount - advancePaid);
        let paymentStatus = dto.paymentStatus || PaymentStatus.UNPAID;
        if (advancePaid >= netAmount && netAmount > 0) {
          paymentStatus = PaymentStatus.PAID;
        } else if (advancePaid > 0) {
          paymentStatus = PaymentStatus.PARTIALLY_PAID;
        }

        const initialStatus = dto.initialStatus || OrderStatus.CONFIRMED;
        const count = await tx.order.count();
        const year = new Date().getFullYear();
        const orderNumber = `ORD-${year}-${String(count + 1).padStart(6, '0')}`;

        // 7. Create Order Record
        const order = await tx.order.create({
          data: {
            orderNumber,
            externalOrderId: cleanExternalOrderId,
            customerId,
            deliveryAddressId,
            billingAddressId,
            channelId: channel.id,
            salesEmployeeId: dto.salesEmployeeId || null,
            orderType: dto.orderType || OrderType.RETAIL,
            status: initialStatus,
            paymentStatus,
            paymentMethod: dto.paymentMethod || PaymentMethod.COD,
            orderDate: dto.orderDate ? new Date(dto.orderDate) : new Date(),
            dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
            billingAddressSnapshot: billingInfo?.snapshot ?? Prisma.JsonNull,
            shippingAddressSnapshot: shippingInfo?.snapshot ?? Prisma.JsonNull,
            shippingCountryId: shippingInfo?.countryId || null,
            shippingStateId: shippingInfo?.stateId || null,
            shippingCityId: shippingInfo?.cityId || null,
            shippingPostalCode: shippingInfo?.postalCode || null,
            importBatchId: dto.importBatchId || null,
            grossAmount,
            discountAmount: itemDiscountSum + orderDiscount,
            taxAmount: roundedTax,
            shippingCost,
            packagingCost,
            allocatedCost,
            productCost: totalProductCost,
            hasReliableCost,
            netAmount,
            amountPaid: advancePaid,
            balanceDue,
            grossProfit,
            profitMarginPct,
            totalUnits,
            customerNotes: dto.customerNotes || null,
            internalNotes: dto.internalNotes || null,
            createdById: userId,
            items: {
              create: preparedItems,
            },
          },
        });

        // 8. Record Initial Status History
        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: null,
            toStatus: initialStatus,
            reason: 'Initial order placement',
            changedById: userId,
          },
        });

        // 10. Record Advance Payment if received
        if (advancePaid > 0) {
          await tx.orderPayment.create({
            data: {
              orderId: order.id,
              paymentMethod: dto.paymentMethod || PaymentMethod.UPI,
              amount: advancePaid,
              transactionRef: dto.paymentTransactionRef || `ADV-${orderNumber}`,
              notes: 'Advance payment received on order creation',
              recordedById: userId,
            },
          });
        }

        return order.id;
      },
      { timeout: 15000 },
    );

    await this.auditLogsService.log({
      userId,
      action: 'CREATE_ORDER',
      module: 'ORDERS',
      recordId: createdOrderId,
      newValues: { orderId: createdOrderId },
    });

    return this.findById(createdOrderId);
  }

  /**
   * 5. PATCH /orders/:id/status - Controlled Status-Transition Workflow
   */
  async updateStatus(id: string, dto: UpdateOrderStatusDto, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found.`);
    }

    const currentStatus = order.status;
    const newStatus = dto.status;

    if (currentStatus === newStatus) {
      return this.findById(id);
    }

    // Status transition validation rules
    if (currentStatus === OrderStatus.CANCELLED) {
      throw new BadRequestException('Cancelled orders cannot be transitioned to another status.');
    }
    if (currentStatus === OrderStatus.DELIVERED && newStatus === OrderStatus.CANCELLED) {
      throw new BadRequestException('Delivered orders cannot be cancelled. Initiate a return instead.');
    }

    await this.prisma.$transaction(async (tx) => {
      const updateData: Prisma.OrderUpdateInput = {
        status: newStatus,
      };

      if (dto.courierName) updateData.courierName = dto.courierName;
      if (dto.trackingNumber) updateData.trackingNumber = dto.trackingNumber;
      if (dto.shippingMethod) updateData.shippingMethod = dto.shippingMethod;

      // Commercial fulfillment timestamps based on status transition
      if (newStatus === OrderStatus.SHIPPED || newStatus === OrderStatus.DISPATCHED) {
        updateData.shippedAt = new Date();
      } else if (newStatus === OrderStatus.DELIVERED) {
        updateData.deliveredAt = new Date();
      } else if (newStatus === OrderStatus.CANCELLED) {
        updateData.cancelledAt = new Date();
      }

      // Update Order
      await tx.order.update({
        where: { id },
        data: updateData,
      });

      // Record History
      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: currentStatus,
          toStatus: newStatus,
          reason: dto.reason || null,
          notes: dto.notes || null,
          changedById: userId,
        },
      });
    }, { timeout: 15000 });

    this.auditLogsService.log({
      userId,
      action: 'UPDATE_ORDER_STATUS',
      module: 'ORDERS',
      recordId: id,
      oldValues: { status: currentStatus },
      newValues: { status: newStatus, courier: dto.courierName, tracking: dto.trackingNumber },
    }).catch(() => {});

    return this.findById(id);
  }

  /**
   * 6. POST /orders/:id/payments - Record Payment Entry
   */
  async recordPayment(id: string, dto: RecordOrderPaymentDto, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { payments: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found.`);
    }

    let calculatedPaid = 0;
    let calculatedBalance = 0;

    await this.prisma.$transaction(async (tx) => {
      // Create payment transaction
      await tx.orderPayment.create({
        data: {
          orderId: id,
          paymentMethod: dto.paymentMethod,
          amount: dto.amount,
          transactionRef: dto.transactionRef || `PAY-${Date.now()}`,
          gatewayFee: dto.gatewayFee || 0,
          isCod: dto.isCod || false,
          isRemitted: dto.isRemitted || false,
          remittedAt: dto.isRemitted ? new Date() : null,
          notes: dto.notes || null,
          recordedById: userId,
        },
      });

      // Recalculate total amount paid
      const allPayments = await tx.orderPayment.findMany({
        where: { orderId: id },
        select: { amount: true },
      });
      calculatedPaid = allPayments.reduce((sum, p) => sum + p.amount, 0);
      calculatedBalance = Math.max(0, order.netAmount - calculatedPaid);

      let paymentStatus: PaymentStatus = PaymentStatus.PARTIALLY_PAID;
      if (calculatedPaid >= order.netAmount) {
        paymentStatus = PaymentStatus.PAID;
      } else if (calculatedPaid <= 0) {
        paymentStatus = PaymentStatus.UNPAID;
      }

      await tx.order.update({
        where: { id },
        data: {
          amountPaid: calculatedPaid,
          balanceDue: calculatedBalance,
          paymentStatus,
        },
      });
    }, { timeout: 15000 });

    this.auditLogsService.log({
      userId,
      action: 'RECORD_PAYMENT',
      module: 'ORDERS',
      recordId: id,
      newValues: { amount: dto.amount, method: dto.paymentMethod, totalPaid: calculatedPaid, balanceDue: calculatedBalance },
    }).catch(() => {});

    return this.findById(id);
  }

  /**
   * 7. POST /orders/:id/returns - Record Commercial Return
   */
  async createReturn(id: string, dto: CreateOrderReturnDto, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found.`);
    }

    return this.prisma.$transaction(async (tx) => {
      const count = await tx.orderReturn.count();
      const returnNumber = `RET-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

      const ret = await tx.orderReturn.create({
        data: {
          orderId: id,
          returnNumber,
          reason: dto.reason,
          refundAmount: dto.refundAmount,
          status: 'RECORDED',
          notes: dto.notes || null,
          processedById: userId,
        },
      });

      const nextRefundAmount = order.refundAmount + dto.refundAmount;
      const nextPaymentStatus =
        order.amountPaid > 0 && nextRefundAmount >= order.amountPaid
          ? PaymentStatus.REFUNDED
          : dto.refundAmount > 0
            ? PaymentStatus.PARTIALLY_REFUNDED
            : order.paymentStatus;

      await tx.order.update({
        where: { id },
        data: {
          status: OrderStatus.RETURNED,
          refundAmount: { increment: dto.refundAmount },
          paymentStatus: nextPaymentStatus,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: OrderStatus.RETURNED,
          reason: `Customer Return #${returnNumber}: ${dto.reason}`,
          changedById: userId,
        },
      });

      return ret;
    });
  }

  /**
   * 7B. POST /orders/:id/refunds - Record Separate Refund Ledger Entry
   */
  async recordRefund(id: string, dto: RecordOrderRefundDto, userId?: string) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found.`);
    }

    await this.prisma.$transaction(async (tx) => {
      const count = await tx.orderRefund.count();
      const refundNumber = `REF-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;

      await tx.orderRefund.create({
        data: {
          refundNumber,
          orderId: id,
          amount: dto.amount,
          refundMethod: dto.refundMethod,
          refundRef: dto.refundRef || null,
          reason: dto.reason,
          notes: dto.notes || null,
          recordedById: userId,
        },
      });

      const newTotalRefund = order.refundAmount + dto.amount;
      const paymentStatus =
        order.amountPaid > 0 && newTotalRefund >= order.amountPaid
          ? PaymentStatus.REFUNDED
          : PaymentStatus.PARTIALLY_REFUNDED;

      await tx.order.update({
        where: { id },
        data: {
          refundAmount: newTotalRefund,
          paymentStatus,
        },
      });
    });

    await this.auditLogsService.log({
      userId,
      action: 'RECORD_REFUND',
      module: 'ORDERS',
      recordId: id,
      newValues: { amount: dto.amount, refundMethod: dto.refundMethod, reason: dto.reason },
    });

    return this.findById(id);
  }

  /**
   * 7C. POST /orders/:id/invoice - Generate Immutable Commercial Invoice Snapshot
   */
  async generateInvoice(id: string, dto: GenerateInvoiceDto, userId?: string) {
    const existingInvoice = await this.prisma.orderInvoice.findUnique({ where: { orderId: id } });
    if (existingInvoice) {
      return existingInvoice;
    }

    const order = await this.findById(id);
    const itemsSnapshot = order.items.map((item) => ({
      productId: item.productId || item.variant.product.id,
      productName: item.productNameSnapshot || item.variant.product.name,
      variantName: item.variantNameSnapshot || item.variant.name,
      sku: item.skuSnapshot || item.variant.sku,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      lineTotal: item.netPrice,
    }));

    const billingSnapshot =
      order.billingAddressSnapshot ||
      (order.billingAddress
        ? {
            addressLine1: order.billingAddress.addressLine1,
            addressLine2: order.billingAddress.addressLine2,
            cityName: order.billingAddress.city?.name,
            stateName: order.billingAddress.state?.name,
            postalCode: order.billingAddress.postalCode,
          }
        : null);

    const shippingSnapshot =
      order.shippingAddressSnapshot ||
      (order.deliveryAddress
        ? {
            addressLine1: order.deliveryAddress.addressLine1,
            addressLine2: order.deliveryAddress.addressLine2,
            cityName: order.deliveryAddress.city?.name,
            stateName: order.deliveryAddress.state?.name,
            postalCode: order.deliveryAddress.postalCode,
          }
        : null);

    const count = await this.prisma.orderInvoice.count();
    const invoiceNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;

    const invoice = await this.prisma.orderInvoice.create({
      data: {
        invoiceNumber,
        orderId: order.id,
        invoiceDate: new Date(),
        customerNameSnapshot: `${order.customer.firstName} ${order.customer.lastName}`.trim(),
        customerEmailSnapshot: order.customer.email || null,
        customerMobileSnapshot: order.customer.mobile,
        billingAddressSnapshot: billingSnapshot ?? Prisma.JsonNull,
        shippingAddressSnapshot: shippingSnapshot ?? Prisma.JsonNull,
        itemsSnapshot,
        subtotal: order.grossAmount,
        discountAmount: order.discountAmount,
        taxAmount: order.taxAmount,
        shippingCost: order.shippingCost,
        grandTotal: order.netAmount,
        notes: dto?.notes || null,
        generatedById: userId,
      },
    });

    await this.auditLogsService.log({
      userId,
      action: 'GENERATE_INVOICE',
      module: 'ORDERS',
      recordId: order.id,
      newValues: { invoiceNumber },
    });

    return invoice;
  }

  /**
   * 7D. GET /orders/:id/invoice - Fetch generated invoice
   */
  async getInvoice(id: string) {
    const invoice = await this.prisma.orderInvoice.findUnique({ where: { orderId: id } });
    if (!invoice) {
      throw new NotFoundException(`Invoice not generated yet for Order ${id}.`);
    }
    return invoice;
  }

  /**
   * 8. GET /orders/customer/:customerId/history - Dedicated Customer Purchase History & LTV
   */
  async getCustomerOrderHistory(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        customerType: true,
      },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID ${customerId} not found.`);
    }

    const orders = await this.prisma.order.findMany({
      where: { customerId },
      orderBy: { orderDate: 'desc' },
      include: {
        channel: { select: { name: true, code: true } },
        payments: {
          orderBy: { receivedAt: 'desc' },
          select: {
            id: true,
            amount: true,
            paymentMethod: true,
            transactionRef: true,
            isCod: true,
            isRemitted: true,
            receivedAt: true,
            notes: true,
          },
        },
        items: {
          include: {
            variant: {
              select: {
                id: true,
                name: true,
                sku: true,
                product: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    const nonCancelled = orders.filter((o) => o.status !== OrderStatus.CANCELLED);
    const totalOrders = orders.length;
    const completedOrders = nonCancelled.length;
    const cancelledOrders = orders.filter((o) => o.status === OrderStatus.CANCELLED).length;
    const returnedOrders = orders.filter((o) => o.status === OrderStatus.RETURNED).length;

    const totalPurchaseValue = nonCancelled.reduce((sum, o) => sum + o.netAmount, 0);
    const totalAmountPaid = nonCancelled.reduce((sum, o) => sum + o.amountPaid, 0);
    const outstandingAmount = Math.max(0, totalPurchaseValue - totalAmountPaid);
    const refundedAmount = orders.reduce((sum, o) => sum + o.refundAmount, 0);

    const averageOrderValue = completedOrders > 0 ? Math.round(totalPurchaseValue / completedOrders) : 0;
    const lastOrderDate = orders[0]?.orderDate || null;

    // Top purchased products
    const productCountMap = new Map<string, { name: string; sku: string; units: number; revenue: number }>();
    for (const o of nonCancelled) {
      for (const item of o.items) {
        const key = item.variantId;
        const existing = productCountMap.get(key) || {
          name: item.productNameSnapshot
            ? `${item.productNameSnapshot} - ${item.variantNameSnapshot || item.variant.name}`
            : item.variant.name,
          sku: item.skuSnapshot || item.variant.sku,
          units: 0,
          revenue: 0,
        };
        existing.units += item.quantity;
        existing.revenue += item.netPrice;
        productCountMap.set(key, existing);
      }
    }

    const topPurchasedProducts = Array.from(productCountMap.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 5);

    return {
      customer: {
        id: customer.id,
        customerCode: customer.customerCode,
        fullName: `${customer.firstName} ${customer.lastName}`,
        mobile: customer.mobile,
        email: customer.email,
        companyName: customer.companyName,
        customerType: customer.customerType.name,
      },
      analytics: {
        lifetimeValue: Math.round(totalPurchaseValue - refundedAmount),
        totalOrders,
        completedOrders,
        cancelledOrders,
        returnedOrders,
        totalPurchaseValue,
        totalAmountPaid,
        outstandingAmount,
        refundedAmount,
        averageOrderValue,
        lastOrderDate,
      },
      topPurchasedProducts,
      orders,
    };
  }

  /**
   * 9. GET /orders/export/excel - Professional Excel Export (.xlsx)
   */
  async exportToExcel(query: QueryOrdersDto): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'DAMIRA Business Management System';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Orders Register');

    sheet.columns = [
      { header: 'Order Number', key: 'orderNumber', width: 20 },
      { header: 'Date', key: 'orderDate', width: 14 },
      { header: 'Customer Code', key: 'customerCode', width: 16 },
      { header: 'Customer Name', key: 'customerName', width: 22 },
      { header: 'Mobile', key: 'mobile', width: 15 },
      { header: 'Channel', key: 'channel', width: 15 },
      { header: 'Order Type', key: 'orderType', width: 14 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Payment Status', key: 'paymentStatus', width: 16 },
      { header: 'Gross (INR)', key: 'grossAmount', width: 14 },
      { header: 'Discount (INR)', key: 'discountAmount', width: 14 },
      { header: 'Net Amount (INR)', key: 'netAmount', width: 16 },
      { header: 'Paid (INR)', key: 'amountPaid', width: 14 },
      { header: 'Balance Due (INR)', key: 'balanceDue', width: 16 },
      { header: 'Profit (INR)', key: 'grossProfit', width: 14 },
      { header: 'State', key: 'state', width: 18 },
      { header: 'City', key: 'city', width: 18 },
      { header: 'Pincode', key: 'pincode', width: 12 },
    ];

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '6B21A8' }, // DAMIRA Purple
    };

    const { data: orders } = await this.findAll({ ...query, limit: 5000, page: 1 });

    for (const o of orders) {
      const snap = (o.shippingAddressSnapshot as any) || null;
      sheet.addRow({
        orderNumber: o.orderNumber,
        orderDate: new Date(o.orderDate).toISOString().split('T')[0],
        customerCode: o.customer.customerCode,
        customerName: `${o.customer.firstName} ${o.customer.lastName}`,
        mobile: o.customer.mobile,
        channel: o.channel.name,
        orderType: o.orderType,
        status: o.status,
        paymentStatus: o.paymentStatus,
        grossAmount: o.grossAmount,
        discountAmount: o.discountAmount,
        netAmount: o.netAmount,
        amountPaid: o.amountPaid,
        balanceDue: o.balanceDue,
        grossProfit: o.hasReliableCost ? o.grossProfit : 0,
        state: snap?.stateName || o.deliveryAddress?.state?.name || 'N/A',
        city: snap?.cityName || o.deliveryAddress?.city?.name || 'N/A',
        pincode: snap?.postalCode || o.deliveryAddress?.postalCode || 'N/A',
      });
    }

    return (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
  }

  /**
   * 10. GET /orders/export/csv - Standard CSV Export
   */
  async exportToCsv(query: QueryOrdersDto): Promise<string> {
    const { data: orders } = await this.findAll({ ...query, limit: 10000, page: 1 });

    const headers = [
      'Order Number',
      'Order Date',
      'Customer Code',
      'Customer Name',
      'Mobile',
      'Email',
      'Sales Channel',
      'Order Type',
      'Order Status',
      'Payment Status',
      'Payment Method',
      'Gross Amount',
      'Discount Amount',
      'Shipping Cost',
      'Tax Amount',
      'Net Amount',
      'Amount Paid',
      'Balance Due',
      'Gross Profit',
      'Profit Margin %',
      'Total Items',
      'Courier Name',
      'Tracking Number',
      'Delivery State',
      'Delivery City',
      'Postal Code',
    ];

    const rows = orders.map((o) => {
      const snap = (o.shippingAddressSnapshot as any) || null;
      return [
        `"${o.orderNumber}"`,
        `"${new Date(o.orderDate).toISOString().split('T')[0]}"`,
        `"${o.customer.customerCode}"`,
        `"${o.customer.firstName} ${o.customer.lastName}"`,
        `"${o.customer.mobile}"`,
        `"${o.customer.email || ''}"`,
        `"${o.channel.name}"`,
        `"${o.orderType}"`,
        `"${o.status}"`,
        `"${o.paymentStatus}"`,
        `"${o.paymentMethod}"`,
        o.grossAmount,
        o.discountAmount,
        o.shippingCost,
        o.taxAmount,
        o.netAmount,
        o.amountPaid,
        o.balanceDue,
        o.hasReliableCost ? o.grossProfit : 0,
        o.hasReliableCost ? o.profitMarginPct : 0,
        o.totalUnits,
        `"${o.courierName || ''}"`,
        `"${o.trackingNumber || ''}"`,
        `"${snap?.stateName || o.deliveryAddress?.state?.name || ''}"`,
        `"${snap?.cityName || o.deliveryAddress?.city?.name || ''}"`,
        `"${snap?.postalCode || o.deliveryAddress?.postalCode || ''}"`,
      ];
    });

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }
}
