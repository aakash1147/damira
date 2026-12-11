import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StockEntryStatus, StockEntryType, StockCountStatus } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import {
  ApproveStockCountDto,
  BatchQueryDto,
  ConfirmStockImportDto,
  CreateStockCountDto,
  CreateStockEntryDto,
  CreateWarehouseDto,
  InventoryQueryDto,
  ReverseStockEntryDto,
  SaveStockCountItemsDto,
  StockAdjustmentDto,
  StockMovementQueryDto,
  StockReportQueryDto,
  UpdateBatchStatusDto,
  UpdateStockEntryDto,
  UpdateWarehouseDto,
  WarehouseTransferDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';
import { StockBatchesService } from './stock-batches.service';
import { StockCountService } from './stock-count.service';
import { StockImportService } from './stock-import.service';
import { StockReportType, StockReportsService } from './stock-reports.service';

@ApiTags('Stock Management & Inventory')
@ApiBearerAuth('bearer-jwt')
@Controller('inventory')
export class InventoryController {
  constructor(
    private readonly inventoryService: InventoryService,
    private readonly stockCountService: StockCountService,
    private readonly stockImportService: StockImportService,
    private readonly stockBatchesService: StockBatchesService,
    private readonly stockReportsService: StockReportsService,
  ) {}

  // =========================================================================
  // OVERVIEW & SKU BALANCES
  // =========================================================================

  @Get('overview')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'Executive Stock Overview KPIs and inventory valuation' })
  getOverview(@Query('warehouseId') warehouseId?: string) {
    return this.inventoryService.getOverview(warehouseId);
  }

  @Get('stock')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'Paginated SKU-wise stock balances with search, filter and sort' })
  findStockList(@Query() query: InventoryQueryDto) {
    return this.inventoryService.findStockList(query);
  }

  @Get('sku/:variantId')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'Individual SKU inventory balance, batches, and movement history' })
  getSkuDetail(
    @Param('variantId') variantId: string,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.inventoryService.getSkuInventoryDetail(variantId, warehouseId);
  }

  // =========================================================================
  // BULK STOCK ENTRIES (DRAFT / POST / REVERSE)
  // =========================================================================

  @Get('stock-entries')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'List bulk stock entries' })
  listStockEntries(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: StockEntryStatus,
    @Query('entryType') entryType?: StockEntryType,
    @Query('warehouseId') warehouseId?: string,
    @Query('search') search?: string,
  ) {
    return this.inventoryService.listStockEntries({
      page: Number(page),
      limit: Number(limit),
      status,
      entryType,
      warehouseId,
      search,
    });
  }

  @Get('stock-entries/:id')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'Get stock entry details and linked movements' })
  getStockEntry(@Param('id') id: string) {
    return this.inventoryService.getStockEntry(id);
  }

  @Post('stock-entries')
  @RequirePermissions('INVENTORY:CREATE_ENTRY')
  @ApiOperation({ summary: 'Create a bulk stock entry (draft or immediate post if authorized)' })
  createStockEntry(
    @Body() dto: CreateStockEntryDto,
    @CurrentUser() user: { id: string; roles?: string[]; permissions?: string[] },
  ) {
    const canPost =
      !!user.roles?.includes('super-admin') ||
      !!user.permissions?.includes('INVENTORY:POST_ENTRY');
    return this.inventoryService.createStockEntry(dto, user.id, canPost);
  }

  @Put('stock-entries/:id')
  @RequirePermissions('INVENTORY:CREATE_ENTRY')
  @ApiOperation({ summary: 'Update a DRAFT bulk stock entry' })
  updateStockEntry(
    @Param('id') id: string,
    @Body() dto: UpdateStockEntryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.inventoryService.updateStockEntry(id, dto, userId);
  }

  @Post('stock-entries/:id/post')
  @RequirePermissions('INVENTORY:POST_ENTRY')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atomically post a DRAFT stock entry to the inventory ledger' })
  postStockEntry(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.inventoryService.postStockEntry(id, userId);
  }

  @Post('stock-entries/:id/reverse')
  @RequirePermissions('INVENTORY:REVERSE')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create compensating reversal transactions for a POSTED stock entry' })
  reverseStockEntry(
    @Param('id') id: string,
    @Body() dto: ReverseStockEntryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.inventoryService.reverseStockEntry(id, dto.reason, userId);
  }

  // =========================================================================
  // INDIVIDUAL SKU STOCK ADJUSTMENT & PURCHASE RECEIPT
  // =========================================================================

  @Post('adjust')
  @RequirePermissions('INVENTORY:ADJUST')
  @ApiOperation({ summary: 'Adjust an individual SKU stock quantity (Set Actual / Increase / Decrease / Damaged / Expired)' })
  adjustSingleSku(@Body() dto: StockAdjustmentDto, @CurrentUser('id') userId: string) {
    return this.inventoryService.adjustSingleSku(dto, userId);
  }

  @Post('purchase-receipt')
  @RequirePermissions('INVENTORY:POST_ENTRY')
  @ApiOperation({ summary: 'Receive purchased goods into stock with duplicate receipt protection' })
  receivePurchaseGoods(
    @Body()
    body: {
      purchaseOrderReference: string;
      supplierName?: string;
      warehouseId?: string;
      notes?: string;
      idempotencyKey?: string;
      items: {
        variantId: string;
        quantityReceived: number;
        unitCost?: number;
        batchNumber?: string;
        manufacturingDate?: string;
        expiryDate?: string;
      }[];
    },
    @CurrentUser('id') userId: string,
  ) {
    return this.inventoryService.receivePurchaseGoods(body, userId);
  }

  // =========================================================================
  // STOCK MOVEMENT LEDGER
  // =========================================================================

  @Get('movements')
  @RequirePermissions('INVENTORY:VIEW_MOVEMENTS')
  @ApiOperation({ summary: 'Query immutable stock movement history' })
  findMovements(@Query() query: StockMovementQueryDto) {
    return this.inventoryService.findMovements(query);
  }

  // =========================================================================
  // PHYSICAL STOCK COUNT
  // =========================================================================

  @Get('stock-counts')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'List physical stock count sessions' })
  listCounts(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: StockCountStatus,
    @Query('warehouseId') warehouseId?: string,
    @Query('search') search?: string,
  ) {
    return this.stockCountService.listCounts({
      page: Number(page),
      limit: Number(limit),
      status,
      warehouseId,
      search,
    });
  }

  @Get('stock-counts/:id')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'Get physical stock count session details' })
  getCount(@Param('id') id: string) {
    return this.stockCountService.getCount(id);
  }

  @Post('stock-counts')
  @RequirePermissions('INVENTORY:STOCK_COUNT')
  @ApiOperation({ summary: 'Create a physical stock count session' })
  createCount(@Body() dto: CreateStockCountDto, @CurrentUser('id') userId: string) {
    return this.stockCountService.createCount(dto, userId);
  }

  @Put('stock-counts/:id/items')
  @RequirePermissions('INVENTORY:STOCK_COUNT')
  @ApiOperation({ summary: 'Save counted stock quantities and calculate variances' })
  saveCountItems(
    @Param('id') id: string,
    @Body() dto: SaveStockCountItemsDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.stockCountService.saveCountItems(id, dto, userId);
  }

  @Post('stock-counts/:id/approve')
  @RequirePermissions('INVENTORY:STOCK_COUNT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve stock count and post non-zero variances to inventory ledger' })
  approveCount(
    @Param('id') id: string,
    @Body() dto: ApproveStockCountDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.stockCountService.approveCount(id, dto, userId);
  }

  // =========================================================================
  // EXCEL / CSV STOCK IMPORT
  // =========================================================================

  @Get('import/template')
  @RequirePermissions('INVENTORY:IMPORT')
  @ApiOperation({ summary: 'Download Stock Import Template (.xlsx or .csv)' })
  async downloadTemplate(
    @Query('format') format: 'xlsx' | 'csv' = 'xlsx',
    @Res() res: Response,
  ) {
    const buffer = await this.stockImportService.generateTemplate(format);
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename=DAMIRA_Stock_Import_Template.csv');
    } else {
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename=DAMIRA_Stock_Import_Template.xlsx');
    }
    res.send(buffer);
  }

  @Post('import/preview')
  @RequirePermissions('INVENTORY:IMPORT')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload Excel/CSV stock file and validate SKUs without posting' })
  previewImport(
    @UploadedFile() file: Express.Multer.File,
    @Query('warehouseId') warehouseId?: string,
  ) {
    if (!file) {
      throw new BadRequestException('Please select an Excel (.xlsx) or CSV (.csv) file.');
    }
    return this.stockImportService.parseAndValidate(file.buffer, file.originalname, warehouseId);
  }

  @Post('import/confirm')
  @RequirePermissions('INVENTORY:IMPORT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm validated stock import and post atomically' })
  confirmImport(@Body() dto: ConfirmStockImportDto, @CurrentUser('id') userId: string) {
    return this.stockImportService.confirmImport(dto, userId);
  }

  @Get('import/history')
  @RequirePermissions('INVENTORY:IMPORT')
  @ApiOperation({ summary: 'List past stock import batches' })
  getImportHistory(@Query('page') page = 1, @Query('limit') limit = 15) {
    return this.stockImportService.getHistory(Number(page), Number(limit));
  }

  @Get('import/:id/error-report')
  @RequirePermissions('INVENTORY:IMPORT')
  @ApiOperation({ summary: 'Download Excel error report for a failed stock import' })
  async downloadImportErrorReport(@Param('id') id: string, @Res() res: Response) {
    const buffer = await this.stockImportService.generateErrorReport(id);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=DAMIRA_Stock_Import_Errors_${id}.xlsx`,
    );
    res.send(buffer);
  }

  // =========================================================================
  // BATCHES & EXPIRY MANAGEMENT
  // =========================================================================

  @Get('batches')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'List food product batches with expiry alert filters' })
  listBatches(@Query() query: BatchQueryDto) {
    return this.stockBatchesService.listBatches(query);
  }

  @Get('batches/:id')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'Batch traceability and movement history' })
  getBatch(@Param('id') id: string) {
    return this.stockBatchesService.getBatchTraceability(id);
  }

  @Patch('batches/:id/status')
  @RequirePermissions('INVENTORY:ADJUST')
  @ApiOperation({ summary: 'Update batch status (ACTIVE / QUARANTINE / EXPIRED)' })
  updateBatchStatus(
    @Param('id') id: string,
    @Body() dto: UpdateBatchStatusDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.stockBatchesService.updateBatchStatus(id, dto, userId);
  }

  // =========================================================================
  // WAREHOUSES & TRANSFERS
  // =========================================================================

  @Get('warehouses')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'List warehouses' })
  listWarehouses(@Query('includeInactive') includeInactive = 'false') {
    return this.inventoryService.listWarehouses(includeInactive === 'true');
  }

  @Post('warehouses')
  @RequirePermissions('INVENTORY:MANAGE_WAREHOUSES')
  @ApiOperation({ summary: 'Create a warehouse' })
  createWarehouse(@Body() dto: CreateWarehouseDto, @CurrentUser('id') userId: string) {
    return this.inventoryService.createWarehouse(dto, userId);
  }

  @Put('warehouses/:id')
  @RequirePermissions('INVENTORY:MANAGE_WAREHOUSES')
  @ApiOperation({ summary: 'Update a warehouse' })
  updateWarehouse(
    @Param('id') id: string,
    @Body() dto: UpdateWarehouseDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.inventoryService.updateWarehouse(id, dto, userId);
  }

  @Post('transfers')
  @RequirePermissions('INVENTORY:MANAGE_WAREHOUSES')
  @ApiOperation({ summary: 'Transfer stock between warehouses with paired TRANSFER_OUT and TRANSFER_IN movements' })
  transferBetweenWarehouses(
    @Body() dto: WarehouseTransferDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.inventoryService.transferBetweenWarehouses(dto, userId);
  }

  // =========================================================================
  // STOCK REPORTS & EXPORTS
  // =========================================================================

  @Get('reports/:reportType')
  @RequirePermissions('INVENTORY:VIEW')
  @ApiOperation({ summary: 'Generate inventory reports (CURRENT_STOCK, VALUATION, LOW_STOCK, EXPIRY, etc.)' })
  getReport(
    @Param('reportType') reportType: StockReportType,
    @Query() query: StockReportQueryDto,
  ) {
    return this.stockReportsService.generateReport(reportType, query);
  }

  @Get('reports/:reportType/export')
  @RequirePermissions('INVENTORY:EXPORT')
  @ApiOperation({ summary: 'Export an inventory report as CSV or Excel' })
  async exportReport(
    @Param('reportType') reportType: StockReportType,
    @Query('format') format: 'csv' | 'excel' = 'excel',
    @Query() query: StockReportQueryDto,
    @Res() res: Response,
  ) {
    const output = await this.stockReportsService.exportReport(reportType, format, query);
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="DAMIRA_${reportType}_${Date.now()}.csv"`,
      );
    } else {
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="DAMIRA_${reportType}_${Date.now()}.xlsx"`,
      );
    }
    res.send(output);
  }
}
