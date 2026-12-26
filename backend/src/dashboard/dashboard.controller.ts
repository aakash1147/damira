import { Controller, Get, Query, Post, Put, Body, Res } from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireAnyPermissions, RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { DashboardService } from './dashboard.service';
import { DashboardQueryDto } from './dto/dashboard.dto';
import { DashboardPreferenceDto, UpsertBusinessTargetDto } from './dto/dashboard.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Dashboard')
@ApiBearerAuth('bearer-jwt')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('executive')
  @RequirePermissions('REPORTS:VIEW')
  @ApiOperation({ summary: 'Database-connected Executive Dashboard KPIs and breakdowns' })
  getExecutiveSummary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getExecutiveSummary(query.startDate, query.endDate);
  }

  @Get('customers')
  @RequirePermissions('CUSTOMERS:VIEW')
  @ApiOperation({ summary: 'Customer counts, type distribution, and recent registrations' })
  getCustomerSummary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getCustomerSummary(query.startDate, query.endDate);
  }

  @Get('employees')
  @RequirePermissions('EMPLOYEES:VIEW')
  @ApiOperation({ summary: 'Employee counts' })
  getEmployeeSummary() {
    return this.dashboardService.getEmployeeSummary();
  }

  @Get('employee-activities')
  @RequirePermissions('EMPLOYEES:VIEW', 'AUDIT_LOGS:VIEW')
  @ApiOperation({ summary: 'Recent employee audit activity' })
  getRecentEmployeeActivities() {
    return this.dashboardService.getRecentEmployeeActivities();
  }

  @Get('orders')
  @RequirePermissions('ORDERS:VIEW')
  @ApiOperation({ summary: 'Date-filtered order overview and recent orders' })
  getOrderSummary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getOrderSummary(query.startDate, query.endDate);
  }

  @Get('expenses')
  @RequirePermissions('EXPENSES:VIEW')
  @ApiOperation({ summary: 'Date-filtered confirmed expense overview' })
  getExpenseSummary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getExpenseSummary(query.startDate, query.endDate);
  }

  @Get('products')
  @RequirePermissions('PRODUCTS:VIEW')
  @ApiOperation({ summary: 'Date-filtered product and SKU performance' })
  getProductSummary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getProductSummary(query.startDate, query.endDate);
  }

  @Get('activities')
  @RequirePermissions('AUDIT_LOGS:VIEW')
  @ApiOperation({ summary: 'Recent cross-module business activity' })
  getRecentActivities() {
    return this.dashboardService.getRecentActivities();
  }

  @Get('payments')
  @RequirePermissions('ORDERS:VIEW')
  getPaymentSummary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getPaymentSummary(query.startDate, query.endDate);
  }

  @Get('alerts')
  @RequireAnyPermissions('ORDERS:VIEW', 'EXPENSES:VIEW')
  getBusinessAlerts(
    @Query() query: DashboardQueryDto,
    @CurrentUser() user: { permissions?: string[]; roles?: string[] },
  ) {
    const permissions = user.roles?.includes('super-admin') ? undefined : user.permissions || [];
    return this.dashboardService.getBusinessAlerts(query.startDate, query.endDate, permissions);
  }

  @Get('customer-retention')
  @RequirePermissions('CUSTOMERS:VIEW', 'ORDERS:VIEW')
  getCustomerRetention(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getCustomerRetention(query.startDate, query.endDate);
  }

  @Get('targets')
  @RequirePermissions('REPORTS:VIEW')
  getTargets(@Query('year') year?: string) {
    return this.dashboardService.getTargets(year ? Number(year) : undefined);
  }

  @Post('targets')
  @RequirePermissions('REPORTS:MANAGE_TARGETS')
  upsertTarget(@Body() dto: UpsertBusinessTargetDto, @CurrentUser('id') userId: string) {
    return this.dashboardService.upsertTarget(dto, userId);
  }

  @Get('preferences')
  getPreference(@CurrentUser('id') userId: string) {
    return this.dashboardService.getPreference(userId);
  }

  @Put('preferences')
  updatePreference(@Body() dto: DashboardPreferenceDto, @CurrentUser('id') userId: string) {
    return this.dashboardService.updatePreference(userId, dto);
  }

  @Get('sales-growth')
  @RequirePermissions('REPORTS:VIEW')
  getSalesGrowth(@Query() query: DashboardQueryDto, @Query('granularity') granularity = 'MONTHLY') {
    return this.dashboardService.getSalesGrowth(query.startDate, query.endDate, granularity);
  }

  @Get('business-health')
  @RequirePermissions('REPORTS:VIEW')
  getBusinessHealth(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getBusinessHealth(query.startDate, query.endDate);
  }

  @Get('export/excel')
  @RequirePermissions('REPORTS:VIEW')
  async exportExcel(@Query() query: DashboardQueryDto, @Res() res: Response) {
    const buffer = await this.dashboardService.exportExcel(query.startDate, query.endDate);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="DAMIRA_Dashboard_${Date.now()}.xlsx"`);
    res.send(buffer);
  }

  @Get('export/pdf')
  @RequirePermissions('REPORTS:VIEW')
  async exportPdf(@Query() query: DashboardQueryDto, @Res() res: Response) {
    const buffer = await this.dashboardService.exportPdf(query.startDate, query.endDate);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="DAMIRA_Dashboard_${Date.now()}.pdf"`);
    res.send(buffer);
  }
}
