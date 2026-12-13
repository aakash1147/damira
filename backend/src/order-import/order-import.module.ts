import { Module } from '@nestjs/common';
import { OrderImportController } from './order-import.controller';
import { OrderImportService } from './order-import.service';
import { OrdersModule } from '../orders/orders.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';

@Module({
  imports: [OrdersModule, AuditLogsModule],
  controllers: [OrderImportController],
  providers: [OrderImportService],
  exports: [OrderImportService],
})
export class OrderImportModule {}
