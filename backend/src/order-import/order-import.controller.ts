import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Param,
  Res,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { Response } from 'express';
import { OrderImportService, ParsedOrderRow } from './order-import.service';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Order Bulk Import')
@ApiBearerAuth('bearer-jwt')
@Controller('order-import')
export class OrderImportController {
  constructor(private readonly orderImportService: OrderImportService) {}

  @Get('template')
  @RequirePermissions('ORDERS:CREATE')
  @ApiOperation({ summary: 'Download bulk order import template (.xlsx or .csv)' })
  async downloadTemplate(
    @Query('format') format: 'xlsx' | 'csv' = 'xlsx',
    @Res() res: Response,
  ) {
    const buffer = await this.orderImportService.generateSampleTemplate(format);
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=DAMIRA_Order_Import_Template.csv');
    } else {
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename=DAMIRA_Order_Import_Template.xlsx');
    }
    res.send(buffer);
  }

  @Post('preview')
  @RequirePermissions('ORDERS:CREATE')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload Excel/CSV order file and preview row-wise validation before confirming' })
  async uploadAndPreview(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Please select an Excel (.xlsx) or CSV (.csv) file to upload.');
    }
    return this.orderImportService.parseAndValidate(file.buffer, file.originalname);
  }

  @Post('confirm')
  @RequirePermissions('ORDERS:CREATE')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm and import validated orders into OMS' })
  async confirmImport(
    @Body()
    body: {
      rows: ParsedOrderRow[];
      fileName: string;
      fileSize: number;
    },
    @CurrentUser('id') userId: string,
  ) {
    return this.orderImportService.executeImport(
      body.rows,
      body.fileName || 'bulk_orders.xlsx',
      body.fileSize || 0,
      userId,
    );
  }

  @Get('history')
  @RequirePermissions('ORDERS:VIEW')
  @ApiOperation({ summary: 'Get bulk order import batch history' })
  async getHistory(@Query('page') page = 1, @Query('limit') limit = 10) {
    return this.orderImportService.getHistory(Number(page), Number(limit));
  }

  @Get(':id/error-report')
  @RequirePermissions('ORDERS:VIEW')
  @ApiOperation({ summary: 'Download Excel error report for failed order import rows' })
  async downloadErrorReport(@Param('id') importId: string, @Res() res: Response) {
    const buffer = await this.orderImportService.generateErrorReport(importId);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=DAMIRA_Order_Import_Errors_${importId}.xlsx`,
    );
    res.send(buffer);
  }
}
