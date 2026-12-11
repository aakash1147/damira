import { Module } from '@nestjs/common';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { PrismaModule } from '../database/prisma.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { StockBatchesService } from './stock-batches.service';
import { StockCountService } from './stock-count.service';
import { StockImportService } from './stock-import.service';
import { StockReportsService } from './stock-reports.service';

@Module({
  imports: [PrismaModule, AuditLogsModule],
  controllers: [InventoryController],
  providers: [
    InventoryService,
    StockCountService,
    StockImportService,
    StockBatchesService,
    StockReportsService,
  ],
  exports: [InventoryService],
})
export class InventoryModule {}
