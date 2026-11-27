import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Response } from 'express';
import { OrdersService } from './orders.service';
import {
  CreateOrderDto,
  QueryOrdersDto,
  UpdateOrderStatusDto,
  RecordOrderPaymentDto,
  CreateOrderReturnDto,
} from './dto/orders.dto';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';

@ApiTags('Order Management System (OMS)')
@ApiBearerAuth('bearer-jwt')
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('dashboard')
  @RequirePermissions('ORDERS:VIEW')
  @ApiOperation({ summary: 'Get OMS Dashboard KPI metrics' })
  async getDashboard() {
    return this.ordersService.getDashboardSummary();
  }

  @Get()
  @RequirePermissions('ORDERS:VIEW')
  @ApiOperation({ summary: 'List orders with search, filters, and pagination' })
  async findAll(@Query() query: QueryOrdersDto) {
    return this.ordersService.findAll(query);
  }

  @Get('customer/:customerId/history')
  @RequirePermissions('ORDERS:VIEW')
  @ApiOperation({ summary: 'Get complete customer order history and lifetime value analytics' })
  async getCustomerHistory(@Param('customerId') customerId: string) {
    return this.ordersService.getCustomerOrderHistory(customerId);
  }

  @Get('export/excel')
  @RequirePermissions('ORDERS:EXPORT')
  @ApiOperation({ summary: 'Export orders register to Excel (.xlsx)' })
  async exportExcel(@Query() query: QueryOrdersDto, @Res() res: Response) {
    const buffer = await this.ordersService.exportToExcel(query);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="DAMIRA_Orders_Register_${Date.now()}.xlsx"`,
    );
    res.send(buffer);
  }

  @Get('export/csv')
  @RequirePermissions('ORDERS:EXPORT')
  @ApiOperation({ summary: 'Export orders register to CSV (.csv)' })
  async exportCsv(@Query() query: QueryOrdersDto, @Res() res: Response) {
    const csv = await this.ordersService.exportToCsv(query);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="DAMIRA_Orders_Register_${Date.now()}.csv"`,
    );
    res.send(csv);
  }

  @Get(':id')
  @RequirePermissions('ORDERS:VIEW')
  @ApiOperation({ summary: 'Get full order details by ID' })
  async findById(@Param('id') id: string) {
    return this.ordersService.findById(id);
  }

  @Post()
  @RequirePermissions('ORDERS:CREATE')
  @ApiOperation({ summary: 'Create new retail, bulk, or marketplace order' })
  async create(@Body() dto: CreateOrderDto, @Req() req: any) {
    const userId = req.user?.id;
    return this.ordersService.create(dto, userId);
  }

  @Patch(':id/status')
  @RequirePermissions('ORDERS:UPDATE_STATUS')
  @ApiOperation({ summary: 'Transition order status with fulfillment tracking' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @Req() req: any,
  ) {
    const userId = req.user?.id;
    return this.ordersService.updateStatus(id, dto, userId);
  }

  @Post(':id/payments')
  @RequirePermissions('ORDERS:MANAGE_PAYMENTS')
  @ApiOperation({ summary: 'Record payment entry (advance, partial, COD remittance)' })
  async recordPayment(
    @Param('id') id: string,
    @Body() dto: RecordOrderPaymentDto,
    @Req() req: any,
  ) {
    const userId = req.user?.id;
    return this.ordersService.recordPayment(id, dto, userId);
  }

  @Post(':id/returns')
  @RequirePermissions('ORDERS:PROCESS_RETURNS')
  @ApiOperation({ summary: 'Process customer return and inspect stock' })
  async createReturn(
    @Param('id') id: string,
    @Body() dto: CreateOrderReturnDto,
    @Req() req: any,
  ) {
    const userId = req.user?.id;
    return this.ordersService.createReturn(id, dto, userId);
  }
}
