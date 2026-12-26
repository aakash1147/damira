import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  InfluencerPaymentPurpose,
  InfluencerStatus,
  Prisma,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { unlink } from 'fs/promises';
import { join, resolve, sep } from 'path';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { createPaginatedResponse } from '../common/pagination/pagination.dto';
import { PrismaService } from '../database/prisma.service';
import { ExpensesService, InfluencerExpenseInput } from '../expenses/expenses.service';
import {
  CreateInfluencerDto,
  CreateInfluencerPaymentDto,
  QueryInfluencerPaymentOptionsDto,
  QueryInfluencerPaymentsDto,
  QueryInfluencersDto,
  UpdateInfluencerDto,
  UpdateInfluencerPaymentDto,
} from './dto/influencer.dto';

const paymentInclude = {
  influencer: {
    select: { id: true, influencerId: true, name: true, instagramUsername: true },
  },
  expense: {
    select: {
      id: true,
      expenseNumber: true,
      title: true,
      isConfirmed: true,
      attachmentPath: true,
      attachmentName: true,
      category: { select: { name: true } },
    },
  },
} satisfies Prisma.InfluencerPaymentInclude;

type InfluencerPaymentRecord = Prisma.InfluencerPaymentGetPayload<{ include: typeof paymentInclude }>;
type InfluencerPaymentFilters = {
  influencerId?: string;
  page?: number;
  limit?: number;
  from?: string;
  to?: string;
  purpose?: InfluencerPaymentPurpose;
  search?: string;
};

@Injectable()
export class InfluencersService {
  private readonly logger = new Logger(InfluencersService.name);
  private readonly paymentInclude = paymentInclude;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogsService,
    private readonly expenses: ExpensesService,
  ) {}

  async overview() {
    const now = new Date();
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const nextYear = new Date(now.getFullYear() + 1, 0, 1);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const [
      totalInfluencers,
      activeInfluencers,
      payments,
      paymentsThisMonth,
      monthlyPayments,
      recentPayments,
    ] = await Promise.all([
      this.prisma.influencer.count({ where: { deletedAt: null } }),
      this.prisma.influencer.count({ where: { deletedAt: null, status: InfluencerStatus.ACTIVE } }),
      this.prisma.influencerPayment.aggregate({ _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.influencerPayment.aggregate({
        where: { paymentDate: { gte: monthStart, lt: nextMonth } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.influencerPayment.findMany({
        where: { paymentDate: { gte: yearStart, lt: nextYear } },
        select: { paymentDate: true, amount: true },
      }),
      this.prisma.influencerPayment.findMany({
        orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
        take: 10,
        include: this.paymentInclude,
      }),
    ]);
    const monthly = Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      total: monthlyPayments
        .filter((payment) => payment.paymentDate.getMonth() === index)
        .reduce((sum, payment) => sum + Number(payment.amount), 0),
    }));
    return {
      totalInfluencers,
      activeInfluencers,
      totalAmountPaid: Number(payments._sum.amount || 0),
      totalPayments: payments._count._all,
      paymentsThisMonth: {
        count: paymentsThisMonth._count._all,
        amount: Number(paymentsThisMonth._sum.amount || 0),
      },
      monthly,
      recentPayments: recentPayments.map((payment) => this.serializePayment(payment)),
    };
  }

  async findAll(query: QueryInfluencersDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const where: Prisma.InfluencerWhereInput = { deletedAt: null };
    if (query.category) where.category = query.category;
    if (query.status) where.status = query.status;
    if (query.search?.trim()) {
      const search = query.search.trim();
      where.OR = [
        { name: { contains: search } },
        { instagramUsername: { contains: search.replace(/^@/, '') } },
      ];
    }

    const orderBy: Prisma.InfluencerOrderByWithRelationInput = {};
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    switch (query.sortBy) {
      case 'name':
      case 'instagramUsername':
      case 'city':
      case 'category':
      case 'followerCount':
      case 'status':
      case 'createdAt':
        orderBy[query.sortBy] = sortOrder;
        break;
      default:
        orderBy.createdAt = 'desc';
    }

    const [influencers, total] = await Promise.all([
      this.prisma.influencer.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
        include: { _count: { select: { payments: true } } },
      }),
      this.prisma.influencer.count({ where }),
    ]);
    const paymentTotals = influencers.length
      ? await this.prisma.influencerPayment.groupBy({
          by: ['influencerId'],
          where: { influencerId: { in: influencers.map((item) => item.id) } },
          _sum: { amount: true },
          _max: { paymentDate: true },
        })
      : [];
    const totalsByInfluencer = new Map(paymentTotals.map((item) => [item.influencerId, item]));
    return createPaginatedResponse(
      influencers.map((influencer) => {
        const payment = totalsByInfluencer.get(influencer.id);
        return {
          ...influencer,
          totalPayments: influencer._count.payments,
          totalAmountPaid: Number(payment?._sum.amount || 0),
          lastPaymentDate: payment?._max.paymentDate || null,
        };
      }),
      total,
      page,
      limit,
    );
  }

  async findPaymentOptions(query: QueryInfluencerPaymentOptionsDto) {
    const page = query.page || 1;
    const limit = query.limit || 100;
    const where: Prisma.InfluencerWhereInput = {
      deletedAt: null,
      status: InfluencerStatus.ACTIVE,
    };
    if (query.search?.trim()) {
      const search = query.search.trim();
      where.OR = [
        { name: { contains: search } },
        { instagramUsername: { contains: search.replace(/^@/, '') } },
      ];
    }
    const [influencers, total] = await Promise.all([
      this.prisma.influencer.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
        select: { id: true, influencerId: true, name: true, instagramUsername: true },
      }),
      this.prisma.influencer.count({ where }),
    ]);
    return createPaginatedResponse(influencers, total, page, limit);
  }

  async findPaymentOption(id: string) {
    const influencer = await this.prisma.influencer.findFirst({
      where: { id, status: InfluencerStatus.ACTIVE, deletedAt: null },
      select: { id: true, influencerId: true, name: true, instagramUsername: true },
    });
    if (!influencer) throw new NotFoundException('Active influencer not found.');
    return influencer;
  }

  async findById(id: string) {
    const influencer = await this.prisma.influencer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!influencer) throw new NotFoundException('Influencer not found.');
    const aggregate = await this.prisma.influencerPayment.aggregate({
      where: { influencerId: id },
      _sum: { amount: true },
      _max: { paymentDate: true },
      _count: { _all: true },
    });
    const totalAmountPaid = Number(aggregate._sum.amount || 0);
    return {
      ...influencer,
      paymentSummary: {
        totalAmountPaid,
        totalPayments: aggregate._count._all,
        lastPaymentDate: aggregate._max.paymentDate,
        averagePaymentAmount: aggregate._count._all ? totalAmountPaid / aggregate._count._all : 0,
      },
    };
  }

  async create(dto: CreateInfluencerDto, userId: string) {
    const username = this.normalizeInstagramUsername(dto.instagramUsername);
    if (username && await this.prisma.influencer.findUnique({ where: { instagramUsername: username } })) {
      throw new ConflictException(`The Instagram username @${username} is already registered.`);
    }
    const influencer = await this.prisma.influencer.create({
      data: {
        influencerId: `DAMIRA-INF-${randomUUID().toUpperCase()}`,
        name: dto.name.trim(),
        instagramUsername: username,
        instagramProfileUrl: dto.instagramProfileUrl || null,
        otherSocialProfileUrl: dto.otherSocialProfileUrl || null,
        contactPerson: dto.contactPerson || null,
        mobileNumber: dto.mobileNumber || null,
        email: dto.email?.toLowerCase() || null,
        city: dto.city || null,
        state: dto.state || null,
        category: dto.category,
        followerCount: dto.followerCount,
        preferredContactMethod: dto.preferredContactMethod || null,
        notes: dto.notes || null,
      },
    }).catch((error: unknown) => {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('An influencer with this Instagram username already exists.');
      }
      throw error;
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      module: 'INFLUENCERS',
      recordId: influencer.id,
      newValues: influencer,
    });
    return influencer;
  }

  async update(id: string, dto: UpdateInfluencerDto, userId: string) {
    const oldInfluencer = await this.findActiveById(id);
    const username = dto.instagramUsername === undefined
      ? undefined
      : this.normalizeInstagramUsername(dto.instagramUsername);
    if (username && username !== oldInfluencer.instagramUsername) {
      const duplicate = await this.prisma.influencer.findUnique({ where: { instagramUsername: username } });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(`The Instagram username @${username} is already registered.`);
      }
    }
    const data: Prisma.InfluencerUpdateInput = {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.instagramUsername !== undefined ? { instagramUsername: username } : {}),
      ...(dto.instagramProfileUrl !== undefined ? { instagramProfileUrl: dto.instagramProfileUrl || null } : {}),
      ...(dto.otherSocialProfileUrl !== undefined ? { otherSocialProfileUrl: dto.otherSocialProfileUrl || null } : {}),
      ...(dto.contactPerson !== undefined ? { contactPerson: dto.contactPerson || null } : {}),
      ...(dto.mobileNumber !== undefined ? { mobileNumber: dto.mobileNumber || null } : {}),
      ...(dto.email !== undefined ? { email: dto.email?.toLowerCase() || null } : {}),
      ...(dto.city !== undefined ? { city: dto.city || null } : {}),
      ...(dto.state !== undefined ? { state: dto.state || null } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.followerCount !== undefined ? { followerCount: dto.followerCount } : {}),
      ...(dto.preferredContactMethod !== undefined ? { preferredContactMethod: dto.preferredContactMethod || null } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
    };
    const influencer = await this.prisma.influencer.update({ where: { id }, data }).catch((error: unknown) => {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('An influencer with this Instagram username already exists.');
      }
      throw error;
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      module: 'INFLUENCERS',
      recordId: id,
      oldValues: oldInfluencer,
      newValues: influencer,
    });
    return influencer;
  }

  async setStatus(id: string, status: InfluencerStatus, userId: string) {
    const oldInfluencer = await this.findActiveById(id);
    const influencer = await this.prisma.influencer.update({ where: { id }, data: { status } });
    await this.audit.log({
      userId,
      action: status === InfluencerStatus.ACTIVE ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'INFLUENCERS',
      recordId: id,
      oldValues: oldInfluencer,
      newValues: influencer,
    });
    return influencer;
  }

  async getInfluencerPayments(influencerId: string, query: QueryInfluencerPaymentsDto) {
    await this.findActiveById(influencerId);
    return this.findPayments({ ...query, influencerId });
  }

  async findPayments(query: InfluencerPaymentFilters) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const where: Prisma.InfluencerPaymentWhereInput = {};
    if (query.influencerId) where.influencerId = query.influencerId;
    if (query.purpose) where.purpose = query.purpose;
    if (query.from || query.to) {
      const paymentDate: Prisma.DateTimeFilter = {};
      if (query.from) paymentDate.gte = new Date(query.from);
      if (query.to) {
        const end = new Date(query.to);
        end.setHours(23, 59, 59, 999);
        paymentDate.lte = end;
      }
      where.paymentDate = paymentDate;
    }
    if (query.search?.trim()) {
      const search = query.search.trim();
      where.OR = [
        { influencer: { name: { contains: search } } },
        { referenceNumber: { contains: search } },
        { campaignName: { contains: search } },
      ];
    }
    const [payments, total] = await Promise.all([
      this.prisma.influencerPayment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
        include: this.paymentInclude,
      }),
      this.prisma.influencerPayment.count({ where }),
    ]);
    return createPaginatedResponse(
      payments.map((payment) => this.serializePayment(payment)),
      total,
      page,
      limit,
    );
  }

  async findPaymentById(id: string) {
    const payment = await this.prisma.influencerPayment.findUnique({
      where: { id },
      include: this.paymentInclude,
    });
    if (!payment) throw new NotFoundException('Influencer payment not found.');
    return this.serializePayment(payment);
  }

  async createPayment(
    dto: CreateInfluencerPaymentDto,
    userId: string,
    file?: Express.Multer.File,
  ) {
    const existing = await this.prisma.influencerPayment.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: this.paymentInclude,
    });
    if (existing) {
      await this.removeUpload(file);
      if (!this.paymentMatches(existing, dto)) {
        throw new ConflictException('This payment submission key was already used for different payment details. Start a new payment entry.');
      }
      return this.serializePayment(existing);
    }

    const influencer = await this.findActiveById(dto.influencerId);
    const paymentDate = new Date(dto.paymentDate);
    const expenseInput = this.expenseInput(influencer.name, dto, userId, file, paymentDate);
    let payment: InfluencerPaymentRecord;
    try {
      payment = await this.prisma.$transaction(async (tx) => {
        const expense = await this.expenses.createInfluencerExpense(tx, expenseInput);
        return tx.influencerPayment.create({
          data: {
            influencerId: influencer.id,
            expenseId: expense.id,
            idempotencyKey: dto.idempotencyKey,
            paymentDate,
            amount: dto.amount,
            paymentMethod: dto.paymentMethod,
            referenceNumber: dto.referenceNumber || null,
            purpose: dto.purpose,
            campaignName: dto.campaignName || null,
            notes: dto.notes || null,
          },
          include: this.paymentInclude,
        });
      });
    } catch (error) {
      await this.removeUpload(file);
      if (this.isUniqueConstraintError(error)) {
        const retry = await this.prisma.influencerPayment.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
          include: this.paymentInclude,
        });
        if (retry) {
          if (!this.paymentMatches(retry, dto)) {
            throw new ConflictException('This payment submission key was already used for different payment details. Start a new payment entry.');
          }
          return this.serializePayment(retry);
        }
        throw new ConflictException('An influencer payment record already exists for the submitted details.');
      }
      throw error;
    }
    await this.audit.log({
      userId,
      action: 'CREATE',
      module: 'INFLUENCER_PAYMENTS',
      recordId: payment.id,
      newValues: payment,
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      module: 'EXPENSES',
      recordId: payment.expenseId,
      newValues: payment.expense,
    });
    return this.serializePayment(payment);
  }

  async updatePayment(
    id: string,
    dto: UpdateInfluencerPaymentDto,
    userId: string,
    file?: Express.Multer.File,
  ) {
    const oldPayment = await this.findPaymentById(id);
    const influencer = await this.findInfluencerForPayment(dto.influencerId, oldPayment.influencerId);
    const expenseInput = this.expenseInput(
      influencer.name,
      dto,
      userId,
      file,
      new Date(dto.paymentDate),
    );
    let payment: InfluencerPaymentRecord;
    try {
      payment = await this.prisma.$transaction(async (tx) => {
        await this.expenses.updateInfluencerExpense(tx, oldPayment.expenseId, expenseInput);
        return tx.influencerPayment.update({
          where: { id },
          data: {
            influencerId: influencer.id,
            paymentDate: new Date(dto.paymentDate),
            amount: dto.amount,
            paymentMethod: dto.paymentMethod,
            referenceNumber: dto.referenceNumber || null,
            purpose: dto.purpose,
            campaignName: dto.campaignName || null,
            notes: dto.notes || null,
          },
          include: this.paymentInclude,
        });
      });
    } catch (error) {
      await this.removeUpload(file);
      throw error;
    }
    if (file && oldPayment.expense.attachmentPath) {
      await this.removeStoredAttachment(oldPayment.expense.attachmentPath);
    }
    await this.audit.log({
      userId,
      action: 'UPDATE',
      module: 'INFLUENCER_PAYMENTS',
      recordId: id,
      oldValues: oldPayment,
      newValues: payment,
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      module: 'EXPENSES',
      recordId: payment.expenseId,
      oldValues: oldPayment.expense,
      newValues: payment.expense,
    });
    return this.serializePayment(payment);
  }

  private async findInfluencerForPayment(id: string, currentId: string) {
    const influencer = await this.prisma.influencer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!influencer) throw new NotFoundException('Influencer not found.');
    if (influencer.status !== InfluencerStatus.ACTIVE && id !== currentId) {
      throw new BadRequestException('New payments can only be assigned to active influencers.');
    }
    return influencer;
  }

  private async findActiveById(id: string) {
    const influencer = await this.prisma.influencer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!influencer) throw new NotFoundException('Influencer not found.');
    return influencer;
  }

  private normalizeInstagramUsername(value?: string | null): string | null {
    const normalized = value?.trim().replace(/^@+/, '').toLowerCase();
    return normalized || null;
  }

  private expenseInput(
    influencerName: string,
    dto: CreateInfluencerPaymentDto | UpdateInfluencerPaymentDto,
    userId: string,
    file: Express.Multer.File | undefined,
    paymentDate: Date,
  ): InfluencerExpenseInput {
    return {
      influencerName,
      amount: dto.amount,
      paymentDate,
      paymentMethod: dto.paymentMethod,
      purpose: dto.purpose,
      campaignName: dto.campaignName || null,
      referenceNumber: dto.referenceNumber || null,
      notes: dto.notes || null,
      userId,
      file,
    };
  }

  private paymentMatches(
    payment: InfluencerPaymentRecord,
    dto: CreateInfluencerPaymentDto,
  ): boolean {
    return payment.influencerId === dto.influencerId
      && payment.paymentDate.toISOString().slice(0, 10) === new Date(dto.paymentDate).toISOString().slice(0, 10)
      && Number(payment.amount) === Number(dto.amount)
      && payment.paymentMethod === dto.paymentMethod
      && payment.referenceNumber === (dto.referenceNumber || null)
      && payment.purpose === dto.purpose
      && payment.campaignName === (dto.campaignName || null)
      && payment.notes === (dto.notes || null);
  }

  private serializePayment(payment: InfluencerPaymentRecord) {
    return { ...payment, amount: Number(payment.amount) };
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private async removeUpload(file?: Express.Multer.File): Promise<void> {
    if (!file) return;
    try {
      await unlink(file.path);
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') return;
      this.logger.warn(`Could not remove an unlinked influencer receipt upload: ${file.path}`);
    }
  }

  private async removeStoredAttachment(relativePath: string): Promise<void> {
    const uploadRoot = resolve(process.cwd(), 'uploads', 'expenses');
    const absolutePath = resolve(process.cwd(), relativePath);
    if (!absolutePath.startsWith(`${uploadRoot}${sep}`)) {
      this.logger.warn('Skipped cleanup for an influencer receipt outside the expense upload directory.');
      return;
    }
    try {
      await unlink(absolutePath);
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') return;
      this.logger.warn(`Could not remove the replaced influencer receipt: ${join('uploads', 'expenses')}`);
    }
  }
}
